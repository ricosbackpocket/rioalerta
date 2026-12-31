CREATE TABLE IF NOT EXISTS kv (k TEXT PRIMARY KEY, v TEXT NOT NULL);
-- Cuántas entradas y cuántos navegadores por día y país; nada de la persona.
CREATE TABLE IF NOT EXISTS visitas (dia TEXT NOT NULL, pais TEXT NOT NULL, veces INTEGER NOT NULL, personas INTEGER NOT NULL, nuevas INTEGER NOT NULL, PRIMARY KEY (dia, pais)) WITHOUT ROWID;
-- Archivo permanente. re: 0 en vivo, 1 recalculado, 2 leído de un gráfico.
CREATE TABLE IF NOT EXISTS nivel (slug TEXT, dia TEXT, v REAL, PRIMARY KEY (slug, dia)) WITHOUT ROWID;
-- Cada medición con su hora (45 días), para recorrer el mapa hora por hora.
CREATE TABLE IF NOT EXISTS lectura (slug TEXT, at TEXT, v REAL, PRIMARY KEY (slug, at)) WITHOUT ROWID;
CREATE INDEX IF NOT EXISTS lectura_at ON lectura (at);
CREATE TABLE IF NOT EXISTS pron (slug TEXT, src TEXT, em TEXT, pts TEXT, re INTEGER NOT NULL DEFAULT 0, PRIMARY KEY (slug, src, em)) WITHOUT ROWID;
-- Muro. "hidden" y las 12 horas solo afectan lo que se muestra; la fila se borra a los 90 días (src/worker.js).
CREATE TABLE IF NOT EXISTS posts (
  id TEXT PRIMARY KEY, at INTEGER NOT NULL, name TEXT NOT NULL, place TEXT NOT NULL DEFAULT '', reg TEXT NOT NULL, txt TEXT NOT NULL, page_lang TEXT,
  k TEXT NOT NULL, ip TEXT, country TEXT, region TEXT, city TEXT, tz TEXT, asn INTEGER, isp TEXT, ua TEXT, langs TEXT, ray TEXT,
  -- hidden: 1 por denuncias, 2 por moderación. ok evita que las denuncias lo vuelvan a ocultar.
  reports INTEGER NOT NULL DEFAULT 0, hidden INTEGER NOT NULL DEFAULT 0, ok INTEGER NOT NULL DEFAULT 0
);
CREATE INDEX IF NOT EXISTS posts_at ON posts (at);
CREATE INDEX IF NOT EXISTS posts_reg ON posts (reg, at);
CREATE INDEX IF NOT EXISTS posts_ip ON posts (ip, at);
CREATE INDEX IF NOT EXISTS posts_k_ip ON posts (k, ip, at);
CREATE INDEX IF NOT EXISTS posts_k_reg ON posts (k, reg, at);
CREATE TABLE IF NOT EXISTS reports (post TEXT NOT NULL, ip TEXT NOT NULL, at INTEGER NOT NULL, PRIMARY KEY (post, ip));
CREATE INDEX IF NOT EXISTS reports_ip ON reports (ip, at);
CREATE TRIGGER IF NOT EXISTS borrar_denuncias AFTER DELETE ON posts BEGIN
  DELETE FROM reports WHERE post = OLD.id;
END;
CREATE TABLE IF NOT EXISTS bloqueos (red TEXT PRIMARY KEY, at INTEGER NOT NULL, until INTEGER NOT NULL, nota TEXT NOT NULL DEFAULT '');
CREATE TABLE IF NOT EXISTS errores (
  id TEXT PRIMARY KEY, at INTEGER NOT NULL, reg TEXT NOT NULL DEFAULT '', sec TEXT NOT NULL DEFAULT '',
  tema TEXT NOT NULL, txt TEXT NOT NULL, lang TEXT, red TEXT NOT NULL, ip TEXT, city TEXT, country TEXT, visto INTEGER NOT NULL DEFAULT 0,
  avisado INTEGER NOT NULL DEFAULT 0
);
CREATE INDEX IF NOT EXISTS errores_avisar ON errores (at) WHERE avisado=0;
CREATE INDEX IF NOT EXISTS errores_at ON errores (at);
CREATE INDEX IF NOT EXISTS errores_red ON errores (red, at);
CREATE INDEX IF NOT EXISTS errores_visto ON errores (visto, at);
CREATE TRIGGER IF NOT EXISTS purgar_errores AFTER INSERT ON errores BEGIN
  DELETE FROM errores WHERE at < NEW.at - 90 * 86400000;
END;
CREATE TABLE IF NOT EXISTS avisos (id TEXT PRIMARY KEY, at INTEGER NOT NULL, until INTEGER NOT NULL, reg TEXT NOT NULL, txt TEXT NOT NULL);
CREATE INDEX IF NOT EXISTS avisos_reg ON avisos (reg, at);
CREATE INDEX IF NOT EXISTS avisos_until ON avisos (until);
CREATE TABLE IF NOT EXISTS admin_attempts (id INTEGER PRIMARY KEY, ip TEXT NOT NULL, at INTEGER NOT NULL);
CREATE INDEX IF NOT EXISTS admin_ip ON admin_attempts (ip, at);
CREATE INDEX IF NOT EXISTS admin_at ON admin_attempts (at);
-- Bot de Telegram: qué zonas eligió cada chat (nada más de la persona) y los avisos por repartir.
CREATE TABLE IF NOT EXISTS tg_subs (chat INTEGER NOT NULL, reg TEXT NOT NULL, PRIMARY KEY (chat, reg)) WITHOUT ROWID;
CREATE INDEX IF NOT EXISTS tg_subs_reg ON tg_subs (reg, chat);
CREATE TABLE IF NOT EXISTS tg_out (id INTEGER PRIMARY KEY AUTOINCREMENT, at INTEGER NOT NULL, pri INTEGER NOT NULL, body TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS tg_to (msg INTEGER NOT NULL, chat INTEGER NOT NULL, regs TEXT NOT NULL, part INTEGER NOT NULL DEFAULT 0, tries INTEGER NOT NULL DEFAULT 0, wait INTEGER NOT NULL DEFAULT 0, PRIMARY KEY (msg, chat)) WITHOUT ROWID;
CREATE INDEX IF NOT EXISTS tg_to_chat ON tg_to (chat);
