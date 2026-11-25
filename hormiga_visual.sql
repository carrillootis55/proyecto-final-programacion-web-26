CREATE DATABASE IF NOT EXISTS hormiga_visual;

USE hormiga_visual;

CREATE TABLE IF NOT EXISTS contactos (
    id INT AUTO_INCREMENT PRIMARY KEY,
    nombre VARCHAR(100) NOT NULL,
    email VARCHAR(150) NOT NULL,
    asunto VARCHAR(50) NOT NULL,
    mensaje TEXT NOT NULL,
    fecha DATETIME DEFAULT CURRENT_TIMESTAMP
);

INSERT INTO contactos
(id, nombre, email, asunto, mensaje, fecha)
VALUES
(1, 'Ana Martinez', 'ana@correo.com',
'caminata',
'Me gustaria cotizar el paquete caminata para diciembre.',
'2026-11-20 10:30:00'),

(2, 'Carlos Ramirez', 'carlos@correo.com',
'express',
'Quisiera conocer los horarios disponibles para una sesion.',
'2026-11-21 12:00:00'),

(3, 'Laura Hernandez', 'laura@correo.com',
'premium',
'Estoy interesada en contratar el paquete premium.',
'2026-11-22 16:30:00');