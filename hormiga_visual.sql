CREATE DATABASE IF NOT EXISTS hormiga_visual
CHARACTER SET utf8mb4
COLLATE utf8mb4_unicode_ci;

USE hormiga_visual;

SET NAMES utf8mb4;
SET FOREIGN_KEY_CHECKS = 0;

-- Cuenta inicial: admin_hormiga / Contraseña: Admin2026!
-- =====================================================
-- TABLA 1: ROLES
-- =====================================================

DROP TABLE IF EXISTS roles;

CREATE TABLE roles (
    id_rol INT UNSIGNED NOT NULL AUTO_INCREMENT,
    nombre VARCHAR(40) NOT NULL,
    descripcion VARCHAR(180) NOT NULL,

    PRIMARY KEY (id_rol),
    UNIQUE KEY uq_roles_nombre (nombre),

    CONSTRAINT chk_roles_nombre
    CHECK (nombre IN ('admin', 'gestor_catalogo', 'gestor_contenido'))

) ENGINE=InnoDB AUTO_INCREMENT=4
DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

INSERT INTO roles (id_rol, nombre, descripcion) VALUES
(1, 'admin', 'Control total del sistema: usuarios, mensajes, fotógrafos, modelos, paquetes y fotografías.'),
(2, 'gestor_catalogo', 'Administración de fotógrafos y paquetes fotográficos.'),
(3, 'gestor_contenido', 'Administración de modelos y fotografías de la galería/carrusel.');

-- =====================================================
-- TABLA 2: USUARIOS
-- =====================================================

DROP TABLE IF EXISTS usuarios;

CREATE TABLE usuarios (
    id_usuario INT UNSIGNED NOT NULL AUTO_INCREMENT,
    nombre_usuario VARCHAR(50) NOT NULL,
    correo VARCHAR(120) NOT NULL,
    password_hash VARCHAR(255) NOT NULL,
    id_rol INT UNSIGNED NOT NULL,
    estado ENUM('ACTIVO', 'INACTIVO') NOT NULL DEFAULT 'ACTIVO',
    fecha_registro DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,

    PRIMARY KEY (id_usuario),
    UNIQUE KEY uq_usuarios_nombre (nombre_usuario),
    UNIQUE KEY uq_usuarios_correo (correo),
    KEY fk_usuarios_rol (id_rol),

    CONSTRAINT fk_usuarios_rol
    FOREIGN KEY (id_rol) REFERENCES roles(id_rol)
    ON UPDATE CASCADE,

    CONSTRAINT chk_usuarios_nombre
    CHECK (CHAR_LENGTH(TRIM(nombre_usuario)) >= 3),

    CONSTRAINT chk_usuarios_correo
    CHECK (correo LIKE '%_@_%._%'),

    CONSTRAINT chk_usuarios_hash
    CHECK (CHAR_LENGTH(password_hash) >= 60)

) ENGINE=InnoDB AUTO_INCREMENT=5
DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

INSERT INTO usuarios
(id_usuario, nombre_usuario, correo, password_hash, id_rol, estado, fecha_registro)
VALUES
(1, 'admin_hormiga', 'admin@hormigavisual.local', '$2y$12$rZPS0D4rgPIu0AWVZE7Y/O36TEP.FtvQhWH5pEQDhh/uhN4CPrSMy', 1, 'ACTIVO', '2026-11-29 17:42:13'),
(2, 'catalogo_hormiga', 'catalogo@hormigavisual.local', '$2y$12$l29dWPXoFdCtfssysnDyAuuvWioJYmbCLNzfFR5.Htetpx8Z6iq1O', 2, 'ACTIVO', '2026-11-29 17:42:13'),
(3, 'contenido_hormiga', 'contenido@hormigavisual.local', '$2y$12$D7psOkoy0tRW7LSCyaYecOEVQhXlPPF.lMTcVh3rRsheD3aHgXx4W', 3, 'ACTIVO', '2026-11-29 17:42:13');

-- =====================================================
-- TABLA 3: FOTOGRAFOS
-- =====================================================

DROP TABLE IF EXISTS fotografos;

CREATE TABLE fotografos (
    id_fotografo INT UNSIGNED NOT NULL AUTO_INCREMENT,
    nombre VARCHAR(100) NOT NULL,
    especialidad VARCHAR(120) NOT NULL,
    descripcion TEXT NOT NULL,
    imagen VARCHAR(255) NOT NULL,
    telefono VARBINARY(255) NOT NULL,
    estado ENUM('ACTIVO', 'INACTIVO') NOT NULL DEFAULT 'ACTIVO',

    PRIMARY KEY (id_fotografo),

    CONSTRAINT chk_fotografos_nombre
    CHECK (CHAR_LENGTH(TRIM(nombre)) >= 2),

    CONSTRAINT chk_fotografos_especialidad
    CHECK (CHAR_LENGTH(TRIM(especialidad)) >= 3),

    CONSTRAINT chk_fotografos_imagen
    CHECK (CHAR_LENGTH(TRIM(imagen)) >= 5)

) ENGINE=InnoDB AUTO_INCREMENT=4
DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

INSERT INTO fotografos
(id_fotografo, nombre, especialidad, descripcion, imagen, telefono, estado)
VALUES
(1, 'Gabriel', 'Retrato Urbano • Blanco y Negro de Alto Contraste • Composición Geométrica',
'Estudiante de Ciencias de la Comunicación enfocado en la narrativa visual cruda y cinematográfica. Su fascinación por la arquitectura paceña y las sombras duras del desierto le permite capturar retratos sinceros con una fuerza expresiva inolvidable.',
'assets/imgIndex/gabo.jpg', X'200EE488974B2020202B20533F122054', 'ACTIVO'),

(2, 'Dante', 'Street Photography • Encuadres Experimentales • Movimiento y Grano',
'Dante busca romper los esquemas tradicionales del retrato estático. Inspirado en la fotografía analógica y la estética de las calles, aprovecha los momentos imprevistos, los reflejos urbanos y la espontaneidad pura para lograr tomas vivas y orgánicas.',
'assets/imgIndex/dante.jpeg', X'2020206B5E140C6A4A203F20155FDAB1', 'ACTIVO'),

(3, 'Jesús', 'Colorimetría Cálida • Dirección de Poses • Moda y Portafolios',
'Jesús combina una técnica meticulosa en gradación de color con una habilidad especial para generar confianza frente al lente. Especializado en hacer que quienes nunca han modelado se sientan plenamente seguros, logrando retratos cálidos y elegantes.',
'assets/imgIndex/jesus.jpeg', X'05201178324237262F2020CFB75E20', 'ACTIVO');

-- =====================================================
-- TABLA 4: MODELOS
-- =====================================================

DROP TABLE IF EXISTS modelos;

CREATE TABLE modelos (
    id_modelo INT UNSIGNED NOT NULL AUTO_INCREMENT,
    nombre VARCHAR(100) NOT NULL,
    descripcion TEXT NOT NULL,
    imagen VARCHAR(255) NOT NULL,
    telefono VARBINARY(255) NOT NULL,
    estado ENUM('ACTIVO', 'INACTIVO') NOT NULL DEFAULT 'ACTIVO',

    PRIMARY KEY (id_modelo),

    CONSTRAINT chk_modelos_nombre
    CHECK (CHAR_LENGTH(TRIM(nombre)) >= 2),

    CONSTRAINT chk_modelos_imagen
    CHECK (CHAR_LENGTH(TRIM(imagen)) >= 5)

) ENGINE=InnoDB AUTO_INCREMENT=5
DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

INSERT INTO modelos
(id_modelo, nombre, descripcion, imagen, telefono, estado)
VALUES
(1, 'Camila',
'Retrato Editorial • Expresión Natural • Moda Urbana. Camila destaca por su naturalidad ante la cámara y una gran versatilidad para proyectos editoriales y de marca.',
'assets/imgIndex/DSC_0586.jpg', X'20202073202020201E58207520333606', 'ACTIVO'),

(2, 'Brandon',
'Streetwear • Retrato de Contraste • Poses Dinámicas. Aporta presencia potente, energía moderna y estética urbana con iluminación lateral y nocturna.',
'assets/imgIndex/DSC_0236.JPG', X'5C6E203178205C72126621187174632020', 'ACTIVO'),

(3, 'Omar',
'Blanco y Negro • Retrato Psicológico • Luz Suave. Perfil predilecto para tomas en blanco y negro, retratos de primer plano y sombras marcadas.',
'assets/imgIndex/DSC_0097.JPG', X'20D7944A20201F050F49D3A2615A2A', 'ACTIVO'),

(4, 'Otilio',
'Casual Urbano • Mirada Directa • Sesiones de Recorrido. Destaca por su naturalidad y dinamismo en sesiones de caminata urbana y luz natural.',
'assets/imgIndex/DSC_0267.jpg', X'202020202072201720206A5B204E20', 'ACTIVO');

-- =====================================================
-- TABLA 5: PAQUETES
-- =====================================================

DROP TABLE IF EXISTS paquetes;

CREATE TABLE paquetes (
    id_paquete INT UNSIGNED NOT NULL AUTO_INCREMENT,
    slug VARCHAR(40) NOT NULL,
    nombre VARCHAR(80) NOT NULL,
    badge VARCHAR(60) NOT NULL,
    precio DECIMAL(10,2) NOT NULL,
    moneda VARCHAR(10) NOT NULL DEFAULT 'MXN',
    resumen VARCHAR(255) NOT NULL,
    imagen VARCHAR(255) NOT NULL,
    alt VARCHAR(180) NOT NULL,
    enlace VARCHAR(120) DEFAULT NULL,

    PRIMARY KEY (id_paquete),
    UNIQUE KEY uq_paquetes_slug (slug),

    CONSTRAINT chk_paquetes_slug
    CHECK (CHAR_LENGTH(TRIM(slug)) >= 2),

    CONSTRAINT chk_paquetes_precio
    CHECK (precio > 0),

    CONSTRAINT chk_paquetes_moneda
    CHECK (CHAR_LENGTH(TRIM(moneda)) >= 3)

) ENGINE=InnoDB AUTO_INCREMENT=6
DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

INSERT INTO paquetes
(id_paquete, slug, nombre, badge, precio, moneda, resumen, imagen, alt, enlace)
VALUES
(1, 'express', 'EXPRESS', 'EXPRESS', 700.00, 'MXN',
'Sesión rápida y esencial, ideal para renovación de redes y retrato personal básico.',
'assets/imgIndex/DSC_0586.jpg', 'Paquete Express Hormiga Visual', 'paqueteexpress.html'),

(2, 'caminata', 'CAMINATA', 'POPULAR', 1200.00, 'MXN',
'Nuestra ruta urbana más solicitada: captura momentos espontáneos en movimiento.',
'assets/imgIndex/DSC_0150.jpg', 'Paquete Caminata Hormiga Visual', 'paquetecaminata.html'),

(3, 'premium', 'PREMIUM', 'EXCLUSIVO', 2000.00, 'MXN',
'La experiencia definitiva con dirección artística y múltiples ambientes de luz.',
'assets/imgIndex/Foto Street-7.jpg', 'Paquete Premium Hormiga Visual', 'paquetepremium.html');

-- =====================================================
-- TABLA 6: PAQUETE_DETALLES
-- =====================================================

DROP TABLE IF EXISTS paquete_detalles;

CREATE TABLE paquete_detalles (
    id_detalle INT UNSIGNED NOT NULL AUTO_INCREMENT,
    id_paquete INT UNSIGNED NOT NULL,
    destacado VARCHAR(60) NOT NULL,
    texto VARCHAR(180) NOT NULL,
    orden TINYINT UNSIGNED NOT NULL DEFAULT 1,

    PRIMARY KEY (id_detalle),
    KEY idx_paquete_detalles_paquete (id_paquete, orden),

    CONSTRAINT fk_paquete_detalles_paquete
    FOREIGN KEY (id_paquete) REFERENCES paquetes(id_paquete)
    ON DELETE CASCADE ON UPDATE CASCADE,

    CONSTRAINT chk_paquete_detalles_orden
    CHECK (orden BETWEEN 1 AND 20)

) ENGINE=InnoDB AUTO_INCREMENT=16
DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

INSERT INTO paquete_detalles
(id_detalle, id_paquete, destacado, texto, orden)
VALUES
(1, 1, '10 fotografías', 'editadas', 1),
(2, 1, '1 hora', 'de sesión', 2),
(3, 1, '1 locación', 'urbana', 3),
(4, 1, 'Sin cambios', 'de outfit', 4),

(5, 2, '20 fotografías', 'editadas', 1),
(6, 2, '2 horas', 'de recorrido urbano', 2),
(7, 2, '2 locaciones', 'seleccionadas', 3),
(8, 2, '1 cambio', 'de outfit (2 atuendos)', 4),

(9, 3, '40 fotografías', 'editadas', 1),
(10, 3, '3 horas o más', 'de sesión', 2),
(11, 3, '3 locaciones', 'distintas', 3),
(12, 3, '3 cambios', 'de outfit', 4);

-- =====================================================
-- TABLA 7: FOTOGRAFIAS
-- =====================================================

DROP TABLE IF EXISTS fotografias;

CREATE TABLE fotografias (
    id_fotografia INT UNSIGNED NOT NULL AUTO_INCREMENT,
    titulo VARCHAR(120) DEFAULT NULL,
    descripcion VARCHAR(255) DEFAULT NULL,
    ruta VARCHAR(255) NOT NULL,
    orientacion ENUM('vertical', 'horizontal') NOT NULL,
    orden INT NOT NULL DEFAULT 0,
    fecha_subida DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    id_fotografo INT UNSIGNED DEFAULT NULL,
    id_modelo INT UNSIGNED DEFAULT NULL,

    PRIMARY KEY (id_fotografia),
    KEY fk_fotografias_fotografo (id_fotografo),
    KEY fk_fotografias_modelo (id_modelo),
    KEY idx_fotografias_orientacion_orden
    (orientacion, orden, id_fotografia),

    CONSTRAINT fk_fotografias_fotografo
    FOREIGN KEY (id_fotografo) REFERENCES fotografos(id_fotografo)
    ON UPDATE CASCADE,

    CONSTRAINT fk_fotografias_modelo
    FOREIGN KEY (id_modelo) REFERENCES modelos(id_modelo)
    ON UPDATE CASCADE,

    CONSTRAINT chk_fotografias_ruta
    CHECK (CHAR_LENGTH(TRIM(ruta)) >= 5),

    CONSTRAINT chk_fotografias_orden
    CHECK (orden >= 0)

) ENGINE=InnoDB AUTO_INCREMENT=9
DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

INSERT INTO fotografias
(id_fotografia, titulo, descripcion, ruta, orientacion, orden, fecha_subida, id_fotografo, id_modelo)
VALUES
(1, 'Retrato Urbano - Omar', 'Luz natural de atardecer en el malecón paceño',
'assets/imgIndex/DSC_0097.JPG', 'vertical', 1, '2026-11-29 17:42:13', 1, 3),

(2, 'Contraste B&N en Centro', 'Sombras arquitectónicas y blanco y negro urbano',
'assets/imgIndex/BYN-7.jpg', 'vertical', 2, '2026-11-29 17:42:13', 1, NULL),

(3, 'Encuadre Street Dinámico', 'Composición urbana en luz natural',
'assets/imgIndex/DSC_0150.jpg', 'vertical', 3, '2026-11-29 17:42:13', 2, NULL),

(4, 'Sesión Streetwear Brandon', 'Iluminación lateral nocturna y estética urbana',
'assets/imgIndex/DSC_0236.JPG', 'vertical', 4, '2026-11-29 17:42:13', 2, 2),

(5, 'Retrato Casual Otilio', 'Recorrido por el centro histórico de La Paz',
'assets/imgIndex/DSC_0267.jpg', 'vertical', 5, '2026-11-29 17:42:13', 3, 4),

(6, 'Retrato Editorial Camila', 'Expresión natural en exteriores urbanos',
'assets/imgIndex/DSC_0586.jpg', 'vertical', 6, '2026-11-29 17:42:13', 3, 1),

(7, 'Interacción Urbana - Calle Centro', 'Composición street en el centro histórico',
'assets/imgIndex/Foto Street-7.jpg', 'horizontal', 1, '2026-11-29 17:42:13', 2, NULL);

-- =====================================================
-- TABLA 8: CONTACTOS
-- =====================================================

DROP TABLE IF EXISTS contactos;

CREATE TABLE contactos (
    id INT UNSIGNED NOT NULL AUTO_INCREMENT,
    nombre VARCHAR(100) NOT NULL,
    email VARCHAR(120) NOT NULL,
    asunto ENUM('express', 'caminata', 'premium', 'otro') NOT NULL,
    mensaje TEXT NOT NULL,
    estado ENUM('NUEVO', 'LEIDO', 'RESPONDIDO') NOT NULL DEFAULT 'NUEVO',
    fecha_registro DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,

    PRIMARY KEY (id),
    KEY idx_contactos_estado_fecha (estado, fecha_registro),

    CONSTRAINT chk_contactos_nombre
    CHECK (CHAR_LENGTH(TRIM(nombre)) >= 3),

    CONSTRAINT chk_contactos_email
    CHECK (email LIKE '%_@_%._%'),

    CONSTRAINT chk_contactos_mensaje
    CHECK (CHAR_LENGTH(TRIM(mensaje)) >= 10)

) ENGINE=InnoDB AUTO_INCREMENT=4
DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

INSERT INTO contactos
(id, nombre, email, asunto, mensaje, estado, fecha_registro)
VALUES
(1, 'Ana Martinez', 'ana@correo.com', 'express',
'Hola, me interesa cotizar el paquete express para este fin de semana en el malecon.',
'NUEVO', '2026-04-14 10:15:00'),

(2, 'Carlos Ramirez', 'carlos@correo.com', 'caminata',
'Quisiera informacion de disponibilidad para dos cambios de outfit en paquete caminata.',
'LEIDO', '2026-04-14 12:30:00');

-- =====================================================
-- FINALIZAR CONFIGURACIÓN
-- =====================================================

SET FOREIGN_KEY_CHECKS = 1;

