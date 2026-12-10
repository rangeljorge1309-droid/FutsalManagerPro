const express = require('express');
const cors = require('cors');
const { Pool } = require('pg');
require('dotenv').config();

const app = express();
app.use(cors());
app.use(express.json());

const pool = new Pool({
  connectionString: process.env.DATABASE_URL,
  ssl: { rejectUnauthorized: false },
});

app.get('/', (req, res) => {
  res.json({ status: 'OK', app: 'FutsalManager Pro API 2026' });
});

// ==========================================
// 1. AUTENTICACIÓN
// ==========================================
app.post('/api/auth/register', async (req, res) => {
  const { email, password } = req.body;
  try {
    const exists = await pool.query('SELECT id FROM usuarios WHERE email = $1', [email]);
    if (exists.rows.length > 0) {
      return res.status(400).json({ message: 'El correo ya está registrado.' });
    }
    const result = await pool.query(
      'INSERT INTO usuarios (email, password) VALUES ($1, $2) RETURNING id, email',
      [email, password]
    );
    res.status(201).json({ ...result.rows[0], token: 'token-' + result.rows[0].id });
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
});

app.post('/api/auth/login', async (req, res) => {
  const { email, password } = req.body;
  try {
    const result = await pool.query(
      'SELECT id, email FROM usuarios WHERE email = $1 AND password = $2',
      [email, password]
    );
    if (result.rows.length === 0) {
      return res.status(401).json({ message: 'Correo o contraseña incorrectos.' });
    }
    res.json({ ...result.rows[0], token: 'token-' + result.rows[0].id });
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
});

// ==========================================
// 2. EQUIPOS Y PLANTILLA DE JUGADORES
// ==========================================
app.get('/api/equipos/usuario/:usuarioId', async (req, res) => {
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
      `INSERT INTO equipos (usuario_id, nombre, delegado_nombre, telefono, categoria, color_primario, color_secundario)
       VALUES ($1, $2, $3, $4, $5, $6, $7) RETURNING *`,
      [usuario_id, nombre, delegado_nombre, telefono, categoria, color_primario || '#B6FF00', color_secundario || '#101820']
    );
    res.status(201).json(result.rows[0]);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

app.get('/api/jugadores/equipo/:equipoId', async (req, res) => {
  try {
    const result = await pool.query(
      'SELECT * FROM jugadores WHERE equipo_id = $1 ORDER BY dorsal ASC',
      [req.params.equipoId]
    );
    res.json(result.rows);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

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

// ==========================================
// 3. CAMPEONATOS PÚBLICOS Y PARTICIPACIÓN DE EQUIPOS
// ==========================================
app.post('/api/torneos', async (req, res) => {
  const {
    organizador_id,
    nombre,
    sede,
    estado,
    cantidad_equipos,
    premio_final,
    costo_trofeos,
    costo_medallas,
    gastos_extra,
    inscripcion_equipo,
  } = req.body;
  try {
    const result = await pool.query(
      `INSERT INTO torneos_publicos
        (organizador_id, nombre, sede, estado, cantidad_equipos, premio_final, costo_trofeos, costo_medallas, gastos_extra, inscripcion_equipo)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10) RETURNING *`,
      [
        organizador_id,
        nombre,
        sede || 'Sede Oficial',
        estado || 'En Curso',
        cantidad_equipos || 8,
        premio_final || 0,
        costo_trofeos || 0,
        costo_medallas || 0,
        gastos_extra || 0,
        inscripcion_equipo || 0,
      ]
    );
    res.status(201).json(result.rows[0]);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

app.get('/api/torneos/buscar', async (req, res) => {
  const q = `%${req.query.q || ''}%`;
  try {
    const result = await pool.query(
      'SELECT * FROM torneos_publicos WHERE nombre ILIKE $1 ORDER BY id DESC',
      [q]
    );
    res.json(result.rows);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// Inscribir o actualizar rendimiento de un equipo en un campeonato
app.post('/api/equipos/:equipoId/torneos', async (req, res) => {
  const { torneo_id, pj, pg, pe, pp, gf, gc, puntos, estado_inscripcion } = req.body;
  try {
    const result = await pool.query(
      `INSERT INTO equipo_torneos (equipo_id, torneo_id, pj, pg, pe, pp, gf, gc, puntos, estado_inscripcion)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)
       ON CONFLICT (equipo_id, torneo_id)
       DO UPDATE SET
         pj = EXCLUDED.pj,
         pg = EXCLUDED.pg,
         pe = EXCLUDED.pe,
         pp = EXCLUDED.pp,
         gf = EXCLUDED.gf,
         gc = EXCLUDED.gc,
         puntos = EXCLUDED.puntos,
         estado_inscripcion = EXCLUDED.estado_inscripcion
       RETURNING *`,
      [
        req.params.equipoId,
        torneo_id,
        pj || 0,
        pg || 0,
        pe || 0,
        pp || 0,
        gf || 0,
        gc || 0,
        puntos || 0,
        estado_inscripcion || 'Inscrito',
      ]
    );
    res.json(result.rows[0]);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// Consultar en qué campeonatos está inscrito un equipo y cómo va en cada uno
app.get('/api/equipos/:equipoId/torneos', async (req, res) => {
  try {
    const result = await pool.query(
      `SELECT et.*, tp.nombre AS torneo_nombre, tp.sede, tp.estado AS torneo_estado
       FROM equipo_torneos et
       JOIN torneos_publicos tp ON et.torneo_id = tp.id
       WHERE et.equipo_id = $1
       ORDER BY et.id DESC`,
      [req.params.equipoId]
    );
    res.json(result.rows);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// ==========================================
// 4. LLAVES Y DETALLE PÚBLICO DE CAMPEONATO (MODO ESPECTADOR)
// ==========================================
app.post('/api/torneos/:torneoId/llaves', async (req, res) => {
  const { id, fase, nombre_cruce, equipo1, equipo2, goles1, goles2, estado } = req.body;
  try {
    if (id) {
      const updated = await pool.query(
        `UPDATE llaves_torneo
         SET fase = $1, nombre_cruce = $2, equipo1 = $3, equipo2 = $4, goles1 = $5, goles2 = $6, estado = $7
         WHERE id = $8 RETURNING *`,
        [fase, nombre_cruce, equipo1, equipo2, goles1 || 0, goles2 || 0, estado || 'programado', id]
      );
      return res.json(updated.rows[0]);
    }
    const result = await pool.query(
      `INSERT INTO llaves_torneo (torneo_id, fase, nombre_cruce, equipo1, equipo2, goles1, goles2, estado)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8) RETURNING *`,
      [req.params.torneoId, fase, nombre_cruce, equipo1, equipo2, goles1 || 0, goles2 || 0, estado || 'programado']
    );
    res.status(201).json(result.rows[0]);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

app.delete('/api/llaves/:llaveId', async (req, res) => {
  try {
    await pool.query('DELETE FROM llaves_torneo WHERE id = $1', [req.params.llaveId]);
    res.json({ deleted: true });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

app.get('/api/torneos/:torneoId/detalle', async (req, res) => {
  const { torneoId } = req.params;
  try {
    const torneo = await pool.query('SELECT * FROM torneos_publicos WHERE id = $1', [torneoId]);
    const llaves = await pool.query('SELECT * FROM llaves_torneo WHERE torneo_id = $1 ORDER BY id ASC', [torneoId]);
    const equipos = await pool.query(
      `SELECT e.*, et.pj, et.pg, et.pe, et.pp, et.gf, et.gc, et.puntos
       FROM equipo_torneos et
       JOIN equipos e ON et.equipo_id = e.id
       WHERE et.torneo_id = $1
       ORDER BY et.puntos DESC, (et.gf - et.gc) DESC`,
      [torneoId]
    );
    const stats = await pool.query(
      `SELECT j.id AS jugador_id, j.nombre_completo, j.dorsal, j.posicion, e.nombre AS equipo_nombre,
              COALESCE(st.goles, 0) AS goles,
              COALESCE(st.asistencias, 0) AS asistencias,
              COALESCE(st.goles_recibidos, 0) AS goles_recibidos,
              COALESCE(st.amarillas, 0) AS amarillas,
              COALESCE(st.rojas, 0) AS rojas
       FROM jugadores j
       LEFT JOIN equipos e ON j.equipo_id = e.id
       LEFT JOIN estadisticas_temporada st ON st.jugador_id = j.id AND st.torneo_id = $1
       WHERE e.id IN (SELECT equipo_id FROM equipo_torneos WHERE torneo_id = $1)
          OR st.torneo_id = $1
       ORDER BY COALESCE(st.goles, 0) DESC, e.nombre ASC, j.dorsal ASC`,
      [torneoId]
    );

    res.json({
      torneo: torneo.rows[0] || null,
      llaves: llaves.rows,
      equipos: equipos.rows,
      estadisticasTemporada: stats.rows,
    });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// ==========================================
// 5. ESTADÍSTICAS POR CAMPEONATO Y ACUMULADO DE TEMPORADA
// ==========================================
app.post('/api/torneos/:torneoId/estadisticas', async (req, res) => {
  const { jugador_id, goles, asistencias, goles_recibidos, amarillas, rojas } = req.body;
  try {
    const result = await pool.query(
      `INSERT INTO estadisticas_temporada (torneo_id, jugador_id, goles, asistencias, goles_recibidos, amarillas, rojas)
       VALUES ($1, $2, $3, $4, $5, $6, $7)
       ON CONFLICT (torneo_id, jugador_id)
       DO UPDATE SET
         goles = EXCLUDED.goles,
         asistencias = EXCLUDED.asistencias,
         goles_recibidos = EXCLUDED.goles_recibidos,
         amarillas = EXCLUDED.amarillas,
         rojas = EXCLUDED.rojas
       RETURNING *`,
      [req.params.torneoId, jugador_id, goles || 0, asistencias || 0, goles_recibidos || 0, amarillas || 0, rojas || 0]
    );
    res.json(result.rows[0]);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// Acumulado de TODA la temporada por equipo (suma todos los campeonatos en los que jugó cada jugador)
app.get('/api/equipos/:equipoId/estadisticas-temporada', async (req, res) => {
  try {
    const result = await pool.query(
      `SELECT j.id AS jugador_id, j.nombre_completo, j.dorsal, j.posicion,
              COALESCE(SUM(st.goles), 0) AS goles,
              COALESCE(SUM(st.asistencias), 0) AS asistencias,
              COALESCE(SUM(st.goles_recibidos), 0) AS goles_recibidos,
              COALESCE(SUM(st.amarillas), 0) AS amarillas,
              COALESCE(SUM(st.rojas), 0) AS rojas
       FROM jugadores j
       LEFT JOIN estadisticas_temporada st ON st.jugador_id = j.id
       WHERE j.equipo_id = $1
       GROUP BY j.id, j.nombre_completo, j.dorsal, j.posicion
       ORDER BY j.dorsal ASC`,
      [req.params.equipoId]
    );
    res.json(result.rows);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// ==========================================
// 6. PARTIDOS EN VIVO Y TABLA DE GOLEADORES
// ==========================================
app.post('/api/partidos/evento', async (req, res) => {
  const { partido_id, equipo_id, jugador_id, torneo_id, tipo_evento, periodo, tiempo_formateado, descripcion } = req.body;
  try {
    if (tipo_evento === 'GOL' && jugador_id) {
      await pool.query(
        'UPDATE jugadores SET goles_totales = COALESCE(goles_totales, 0) + 1 WHERE id = $1',
        [jugador_id]
      );
      if (torneo_id) {
        await pool.query(
          `INSERT INTO estadisticas_temporada (torneo_id, jugador_id, goles)
           VALUES ($1, $2, 1)
           ON CONFLICT (torneo_id, jugador_id)
           DO UPDATE SET goles = estadisticas_temporada.goles + 1`,
          [torneo_id, jugador_id]
        );
      }
    }

    if (tipo_evento === 'GOL_RECIBIDO' && jugador_id && torneo_id) {
      await pool.query(
        `INSERT INTO estadisticas_temporada (torneo_id, jugador_id, goles_recibidos)
         VALUES ($1, $2, 1)
         ON CONFLICT (torneo_id, jugador_id)
         DO UPDATE SET goles_recibidos = estadisticas_temporada.goles_recibidos + 1`,
        [torneo_id, jugador_id]
      );
    }

    try {
      const result = await pool.query(
        `INSERT INTO eventos_partido (partido_id, equipo_id, jugador_id, tipo_evento, periodo, tiempo_formateado, descripcion)
         VALUES ($1, $2, $3, $4, $5, $6, $7) RETURNING *`,
        [partido_id || 1, equipo_id, jugador_id || null, tipo_evento, periodo, tiempo_formateado, descripcion]
      );
      return res.json(result.rows[0]);
    } catch (e) {
      return res.json({ ok: true });
    }
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

app.get('/api/estadisticas/goleadores', async (req, res) => {
  try {
    const result = await pool.query(
      `SELECT j.id AS jugador_id, j.nombre_completo, j.dorsal,
              COALESCE(SUM(st.goles), j.goles_totales, 0) AS goles_totales,
              e.nombre AS equipo_nombre
       FROM jugadores j
       LEFT JOIN equipos e ON j.equipo_id = e.id
       LEFT JOIN estadisticas_temporada st ON st.jugador_id = j.id
       GROUP BY j.id, j.nombre_completo, j.dorsal, j.goles_totales, e.nombre
       HAVING COALESCE(SUM(st.goles), j.goles_totales, 0) > 0
       ORDER BY goles_totales DESC`
    );
    res.json(result.rows);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

const PORT = process.env.PORT || 3000;
app.listen(PORT, () => {
  console.log(`Servidor FutsalManager Pro corriendo en puerto ${PORT}`);
});