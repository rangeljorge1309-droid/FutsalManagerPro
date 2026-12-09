const express = require('express');
const cors = require('cors');
const pool = require('./db');

const app = express();
app.use(cors());
app.use(express.json());

// --- 1. AUTENTICACIÓN ---
app.post('/api/auth/login', async (req, res) => {
  const { email, password } = req.body;
  try {
    const userQuery = await pool.query(
      'SELECT id, email, password_hash FROM usuarios WHERE email = $1',
      [email]
    );
    if (userQuery.rows.length === 0) {
      return res.status(401).json({ message: 'Usuario no encontrado.' });
    }
    const user = userQuery.rows[0];
    if (user.password_hash !== password) {
      return res.status(401).json({ message: 'Contraseña incorrecta.' });
    }
    return res.json({ id: user.id, email: user.email, token: 'jwt_futsal_pro' });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

app.post('/api/auth/register', async (req, res) => {
  const { email, password } = req.body;
  try {
    const existing = await pool.query('SELECT id FROM usuarios WHERE email = $1', [email]);
    if (existing.rows.length > 0) {
      return res.status(400).json({ message: 'El correo ya está registrado.' });
    }
    const userResult = await pool.query(
      'INSERT INTO usuarios (email, password_hash) VALUES ($1, $2) RETURNING id, email',
      [email, password]
    );
    const newUser = userResult.rows[0];
    await pool.query('INSERT INTO configuracion_usuario (usuario_id) VALUES ($1)', [newUser.id]);
    return res.status(201).json({ id: newUser.id, email: newUser.email, token: 'jwt_futsal_pro' });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// --- 2. EQUIPOS Y COLORES DE UNIFORME ---
app.get('/api/equipos/:usuarioId', async (req, res) => {
  try {
    const result = await pool.query(
      'SELECT * FROM equipos WHERE usuario_id = $1 ORDER BY id DESC',
      [req.params.usuarioId]
    );
    res.json(result.rows);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

app.post('/api/equipos', async (req, res) => {
  const { usuario_id, nombre, delegado_nombre, telefono, categoria, color_primario, color_secundario } = req.body;
  try {
    const result = await pool.query(
      `INSERT INTO equipos (usuario_id, nombre, delegado_nombre, telefono, categoria)
       VALUES ($1, $2, $3, $4, $5) RETURNING *`,
      [usuario_id, nombre, delegado_nombre, telefono, categoria]
    );
    res.status(201).json({ ...result.rows[0], color_primario, color_secundario });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// --- 3. JUGADORES ---
app.post('/api/jugadores', async (req, res) => {
  const { equipo_id, nombre_completo, documento_identidad, dorsal, posicion } = req.body;
  try {
    const result = await pool.query(
      `INSERT INTO jugadores (equipo_id, nombre_completo, documento_identidad, dorsal, posicion, estado)
       VALUES ($1, $2, $3, $4, $5, 'activo') RETURNING *`,
      [equipo_id, nombre_completo, documento_identidad, dorsal, posicion]
    );
    res.status(201).json(result.rows[0]);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

app.post('/api/jugadores', async (req, res) => {
  const { equipo_id, nombre_completo, documento_identidad, dorsal, posicion } = req.body;
  try {
    const result = await pool.query(
      `INSERT INTO jugadores (equipo_id, nombre_completo, documento_identidad, dorsal, posicion, estado)
       VALUES ($1, $2, $3, $4, $5, 'ACTIVO') RETURNING *`,
      [equipo_id, nombre_completo, documento_identidad, dorsal, posicion]
    );
    res.status(201).json(result.rows[0]);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// --- 4. PARTIDOS Y MINUTO A MINUTO ---
app.get('/api/partidos', async (req, res) => {
  try {
    const result = await pool.query('SELECT * FROM partidos ORDER BY id DESC');
    res.json(result.rows);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

app.post('/api/partidos', async (req, res) => {
  const { jornada_id, equipo_local_id, equipo_visitante_id } = req.body;
  try {
    const result = await pool.query(
      `INSERT INTO partidos (jornada_id, equipo_local_id, equipo_visitante_id, marcador_local, marcador_visitante, estado)
       VALUES ($1, $2, $3, 0, 0, 'EN_CURSO') RETURNING *`,
      [jornada_id || 1, equipo_local_id, equipo_visitante_id]
    );
    res.status(201).json(result.rows[0]);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

app.post('/api/partidos/evento', async (req, res) => {
  const { partido_id, equipo_id, jugador_id, tipo_evento, periodo, tiempo_formateado, descripcion } = req.body;
  try {
    const result = await pool.query(
      `INSERT INTO eventos_partido 
        (partido_id, equipo_id, jugador_id, tipo_evento, periodo, tiempo_formateado, descripcion)
       VALUES ($1, $2, $3, $4, $5, $6, $7) RETURNING *`,
      [partido_id, equipo_id, jugador_id, tipo_evento, periodo, tiempo_formateado, descripcion]
    );

    if (tipo_evento === 'GOL') {
      await pool.query(
        `UPDATE partidos 
         SET marcador_local = marcador_local + (CASE WHEN equipo_local_id = $1 THEN 1 ELSE 0 END),
             marcador_visitante = marcador_visitante + (CASE WHEN equipo_visitante_id = $1 THEN 1 ELSE 0 END)
         WHERE id = $2`,
        [equipo_id, partido_id]
      );
    }
    res.json(result.rows[0]);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// --- 5. ESTADÍSTICAS ---
app.get('/api/estadisticas/goleadores', async (req, res) => {
  try {
    const result = await pool.query('SELECT * FROM vista_tabla_goleadores');
    res.json(result.rows);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

const PORT = process.env.PORT || 3000;
app.listen(PORT, () => {
  console.log(`Servidor API corriendo en el puerto ${PORT}`);
});