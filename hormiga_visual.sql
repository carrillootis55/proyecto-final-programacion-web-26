-- HORMIGA VISUAL | (Programación Web y Base de Datos II)
-- Contiene tablas, datos iniciales, vista, procedimiento, triggers y permisos.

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
(1, 'admin_hormiga', 'admin@hormigavisual.local', '$2y$12$7oiCmEAmadCbBZm73yZNrOUeA51I4moZdsNHlEwHfec9CBAsk0RB6', 1, 'ACTIVO', '2026-11-29 17:42:13'),
(2, 'catalogo_hormiga', 'catalogo@hormigavisual.local', '$2y$12$k1ncRBaWPePNeYfgeM4Pm.PzTO.EbY7bnsifdPsbCyH4OZ92khuAm', 2, 'ACTIVO', '2026-11-29 17:42:13'),
(3, 'contenido_hormiga', 'contenido@hormigavisual.local', '$2y$12$RLkd98AIm7ALZwy5dFAea.wiiiadGEc0Kb0RoVQs.7ofsZS5D1Qb2', 3, 'ACTIVO', '2026-11-29 17:42:13');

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
'assets/imgIndex/gabo.jpg', X'', 'ACTIVO'),

(2, 'Dante', 'Street Photography • Encuadres Experimentales • Movimiento y Grano',
'Dante busca romper los esquemas tradicionales del retrato estático. Inspirado en la fotografía analógica y la estética de las calles, aprovecha los momentos imprevistos, los reflejos urbanos y la espontaneidad pura para lograr tomas vivas y orgánicas.',
'assets/imgIndex/dante.jpeg', X'', 'ACTIVO'),

(3, 'Jesús', 'Colorimetría Cálida • Dirección de Poses • Moda y Portafolios',
'Jesús combina una técnica meticulosa en gradación de color con una habilidad especial para generar confianza frente al lente. Especializado en hacer que quienes nunca han modelado se sientan plenamente seguros, logrando retratos cálidos y elegantes.',
'assets/imgIndex/jesus.jpeg', X'', 'ACTIVO');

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
'assets/imgIndex/DSC_0586.jpg', X'', 'ACTIVO'),

(2, 'Brandon',
'Streetwear • Retrato de Contraste • Poses Dinámicas. Aporta presencia potente, energía moderna y estética urbana con iluminación lateral y nocturna.',
'assets/imgIndex/DSC_0236.JPG', X'', 'ACTIVO'),

(3, 'Omar',
'Blanco y Negro • Retrato Psicológico • Luz Suave. Perfil predilecto para tomas en blanco y negro, retratos de primer plano y sombras marcadas.',
'assets/imgIndex/DSC_0097.JPG', X'', 'ACTIVO'),

(4, 'Otilio',
'Casual Urbano • Mirada Directa • Sesiones de Recorrido. Destaca por su naturalidad y dinamismo en sesiones de caminata urbana y luz natural.',
'assets/imgIndex/DSC_0267.jpg', X'', 'ACTIVO');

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
    asunto VARCHAR(40) NOT NULL,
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

USE hormiga_visual;
-- El asunto guarda el slug histórico, incluso si un paquete se elimina.
ALTER TABLE contactos MODIFY asunto VARCHAR(40) NOT NULL;

CREATE OR REPLACE VIEW vista_resumen_admin AS
SELECT (SELECT COUNT(*) FROM contactos) AS contactos,
       (SELECT COUNT(*) FROM paquetes) AS paquetes,
       (SELECT COUNT(*) FROM fotografias) AS fotografias,
       (SELECT COUNT(*) FROM fotografos) AS fotografos,
       (SELECT COUNT(*) FROM modelos) AS modelos,
       (SELECT COUNT(*) FROM usuarios) AS usuarios;

DROP PROCEDURE IF EXISTS sp_actualizar_contacto;
DROP TRIGGER IF EXISTS tr_usuarios_after_insert;
DROP TRIGGER IF EXISTS tr_usuarios_before_update;
DROP TRIGGER IF EXISTS tr_usuarios_before_delete;
-- Una sola fila sirve como contador y punto de bloqueo para cambios concurrentes.
CREATE TABLE IF NOT EXISTS control_administradores (
    id TINYINT UNSIGNED PRIMARY KEY,
    total_activos INT UNSIGNED NOT NULL,
    CHECK (id=1)
) ENGINE=InnoDB;
INSERT INTO control_administradores (id,total_activos)
SELECT 1,COUNT(*) FROM usuarios WHERE id_rol=1 AND estado='ACTIVO'
ON DUPLICATE KEY UPDATE total_activos=VALUES(total_activos);

DELIMITER $$
CREATE PROCEDURE sp_actualizar_contacto(
    IN p_id INT UNSIGNED, IN p_nombre VARCHAR(100), IN p_email VARCHAR(120),
    IN p_asunto VARCHAR(40), IN p_mensaje TEXT, IN p_estado VARCHAR(15)
)
SQL SECURITY INVOKER
BEGIN
    IF p_estado IS NULL OR p_estado NOT IN ('NUEVO','LEIDO','RESPONDIDO') THEN
        SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'Estado de contacto inválido';
    END IF;
    UPDATE contactos SET nombre=p_nombre, email=p_email, asunto=p_asunto,
        mensaje=p_mensaje, estado=p_estado WHERE id=p_id;
END$$

-- El contador se modifica dentro de la misma operación que el usuario.
-- InnoDB bloquea esta fila; si falla la operación se revierte también el contador.
CREATE TRIGGER tr_usuarios_after_insert AFTER INSERT ON usuarios FOR EACH ROW
BEGIN
    IF NEW.id_rol = 1 AND NEW.estado = 'ACTIVO' THEN
        UPDATE control_administradores SET total_activos=total_activos+1 WHERE id=1;
    END IF;
END$$
CREATE TRIGGER tr_usuarios_before_update BEFORE UPDATE ON usuarios FOR EACH ROW
BEGIN
    IF OLD.id_rol = 1 AND OLD.estado = 'ACTIVO'
       AND (NEW.id_rol <> 1 OR NEW.estado <> 'ACTIVO') THEN
        UPDATE control_administradores SET total_activos=total_activos-1 WHERE id=1 AND total_activos>1;
        IF ROW_COUNT() = 0 THEN
            SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'Debe existir al menos un administrador activo';
        END IF;
    ELSEIF (OLD.id_rol <> 1 OR OLD.estado <> 'ACTIVO') AND NEW.id_rol=1 AND NEW.estado='ACTIVO' THEN
        UPDATE control_administradores SET total_activos=total_activos+1 WHERE id=1;
    END IF;
END$$
CREATE TRIGGER tr_usuarios_before_delete BEFORE DELETE ON usuarios FOR EACH ROW
BEGIN
    IF OLD.id_rol = 1 AND OLD.estado = 'ACTIVO' THEN
        UPDATE control_administradores SET total_activos=total_activos-1 WHERE id=1 AND total_activos>1;
        IF ROW_COUNT() = 0 THEN
            SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'Debe existir al menos un administrador activo';
        END IF;
    END IF;
END$$
DELIMITER ;


-- =====================================================
-- SEGURIDAD Y CONTROL DE ACCESO
-- =====================================================

-- Creacion del usuario para la conexion con la aplicacion web.
CREATE USER IF NOT EXISTS 'hormiga_app'@'localhost'
IDENTIFIED BY 'CAMBIAR_POR_CONTRASENA_LOCAL';

-- Configuracion de la contraseña y permisos del usuario.
ALTER USER 'hormiga_app'@'localhost'
IDENTIFIED BY 'CAMBIAR_POR_CONTRASENA_LOCAL';

REVOKE ALL PRIVILEGES, GRANT OPTION FROM 'hormiga_app'@'localhost';

-- Asignacion de permisos sobre las tablas.
GRANT SELECT ON hormiga_visual.roles TO 'hormiga_app'@'localhost';

GRANT SELECT, INSERT, UPDATE, DELETE ON hormiga_visual.usuarios TO 'hormiga_app'@'localhost';

GRANT SELECT, INSERT, UPDATE, DELETE ON hormiga_visual.contactos TO 'hormiga_app'@'localhost';

GRANT SELECT, INSERT, UPDATE, DELETE ON hormiga_visual.paquetes TO 'hormiga_app'@'localhost';

GRANT SELECT, INSERT, DELETE ON hormiga_visual.paquete_detalles TO 'hormiga_app'@'localhost';

GRANT SELECT, INSERT, UPDATE, DELETE ON hormiga_visual.fotografos TO 'hormiga_app'@'localhost';

GRANT SELECT, INSERT, UPDATE, DELETE ON hormiga_visual.modelos TO 'hormiga_app'@'localhost';

GRANT SELECT, INSERT, UPDATE, DELETE ON hormiga_visual.fotografias TO 'hormiga_app'@'localhost';

-- Permiso para consultar la vista.
GRANT SELECT ON hormiga_visual.vista_resumen_admin TO 'hormiga_app'@'localhost';

-- Permiso para ejecutar el procedimiento almacenado.
GRANT EXECUTE ON PROCEDURE hormiga_visual.sp_actualizar_contacto TO 'hormiga_app'@'localhost';

-- Consulta de los permisos asignados.
SHOW GRANTS FOR 'hormiga_app'@'localhost';
