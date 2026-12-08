-- Reseñas de clientes (formulario /resena). Entran como 'pending' y se aprueban en el panel.
-- service_month: mes y año del servicio que indicó el cliente (YYYY-MM).
-- shown_month: fecha que se muestra en la web (por defecto la del servicio; se corrige en el panel).
-- is_test = 1: datos de prueba (se borran con DELETE FROM reviews WHERE is_test = 1).
CREATE TABLE IF NOT EXISTS reviews (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT NOT NULL,
    email TEXT NOT NULL,
    service TEXT,
    rating INTEGER NOT NULL CHECK (rating BETWEEN 1 AND 5),
    body TEXT NOT NULL,
    service_month TEXT,
    shown_month TEXT,
    consent INTEGER NOT NULL DEFAULT 1,
    status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'approved', 'rejected')),
    is_test INTEGER NOT NULL DEFAULT 0,
    created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TEXT
);
CREATE INDEX IF NOT EXISTS idx_reviews_status ON reviews(status, shown_month);
