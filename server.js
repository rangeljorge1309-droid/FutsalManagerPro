const express = require('express');
const cors = require('cors');
const pool = require('./db');

const app = express();
app.use(cors());
app.use(express.json());

// 1. Endpoint: Login de Usuario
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

    return res.json({ id: user.id, email: user.email, token: 'mock_jwt_token' });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// 2. Endpoint: Registro de Nuevo Usuario
app.post('/api/auth/register', async (req, res) => {
  const { email, password } = req.body;
  try {
    const existingUser = await pool.query(
      'SELECT id FROM usuarios WHERE email = $1',
      [email]
    );

    if (existingUser.rows.length > 0) {
      return res.status(400).json({ message: 'El correo electrónico ya está registrado.' });
    }

    const userResult = await pool.query(
      'INSERT INTO usuarios (email, password_hash) VALUES ($1, $2) RETURNING id, email',
      [email, password]
    );

    const newUser = userResult.rows[0];

    await pool.query(
      'INSERT INTO configuracion_usuario (usuario_id) VALUES ($1)',
      [newUser.id]
    );

    return res.status(201).json({ id: newUser.id, email: newUser.email, token: 'mock_jwt_token' });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// 3. Endpoint: Obtener Jugadores por Equipo
app.get('/api/jugadores/equipo/:equipoId', async (req, res) => {
  const { equipoId } = req.params;
  try {
    const result = await pool.query(
      'SELECT * FROM jugadores WHERE equipo_id = $1 ORDER BY dorsal ASC',
      [equipoId]
    );
    res.json(result.rows);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// 4. Endpoint: Registrar Evento de Partido en Vivo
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

// 5. Endpoint: Vista Automatizada de Goleadores
app.get('/api/estadisticas/goleadores', async (req, res) => {
  try {
    const result = await pool.query('SELECT * FROM vista_tabla_goleadores');
    res.json(result.rows);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

const PORT = 3000;
app.listen(PORT, () => {
  console.log(`Servidor API corriendo en http://localhost:${PORT}`);
});