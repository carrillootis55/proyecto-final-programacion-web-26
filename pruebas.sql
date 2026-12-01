-- =====================================================
-- HORMIGA VISUAL: PRUEBAS DE BASE DE DATOS
-- =====================================================

USE hormiga_visual;
-- =====================================================
-- PRUEBA 1: VISTA
-- =====================================================

SELECT * FROM vista_resumen_admin;


-- =====================================================
-- PRUEBA 2: CONTADOR DE ADMINISTRADORES
-- =====================================================

-- Consultar el contador.
SELECT total_activos
FROM control_administradores
WHERE id = 1;

-- Consultar la cantidad real de administradores activos.
SELECT COUNT(*) AS administradores_activos_reales
FROM usuarios
WHERE id_rol = 1 AND estado = 'ACTIVO';


-- =====================================================
-- PRUEBA 3: HASH DE CONTRASEÑAS
-- =====================================================

SELECT nombre_usuario, LENGTH(password_hash) AS longitud_hash
FROM usuarios;


-- =====================================================
-- PRUEBA 4: CIFRADO DE TELEFONOS
-- =====================================================

SELECT nombre, HEX(telefono) AS telefono_cifrado
FROM fotografos;


-- =====================================================
-- PRUEBA 5: TRIGGERS
-- =====================================================

SHOW TRIGGERS;

-- =====================================================
-- PRUEBA 6: PROCEDIMIENTO ALMACENADO
-- =====================================================

SHOW CREATE PROCEDURE sp_actualizar_contacto;

-- Utilizar el ID de un contacto existente.
START TRANSACTION;

CALL sp_actualizar_contacto(
    1,
    'Prueba Temporal',
    'prueba@example.com',
    'otro',
    'Mensaje temporal de verificación',
    'RESPONDIDO'
);

-- Consultar los datos modificados.
SELECT id, nombre, estado
FROM contactos
WHERE id = 1;

-- Revertir los cambios realizados.
ROLLBACK;

-- Comprobar que se conservaron los datos originales.
SELECT id, nombre, estado
FROM contactos
WHERE id = 1;


-- =====================================================
-- PRUEBA 7: TRANSACCION Y ROLLBACK
-- =====================================================

START TRANSACTION;

-- Registrar un paquete de prueba.
INSERT INTO paquetes
(slug, nombre, badge, precio, moneda, resumen, imagen, alt)
VALUES
(
    'prueba-transaccion',
    'Prueba',
    'PRUEBA',
    100,
    'MXN',
    'Prueba de rollback',
    'assets/imgIndex/gabo.jpg',
    'Prueba'
);

-- Obtener el ID del paquete registrado.
SET @id_prueba = LAST_INSERT_ID();

-- Registrar los detalles del paquete.
INSERT INTO paquete_detalles
(id_paquete, destacado, texto, orden)
VALUES
(@id_prueba, 'Prueba', 'Temporal', 1);

-- Revertir las inserciones de ambas tablas.
ROLLBACK;

-- Las siguientes consultas deben devolver cero registros.
SELECT * FROM paquetes
WHERE slug = 'prueba-transaccion';

SELECT * FROM paquete_detalles
WHERE id_paquete = @id_prueba;


-- =====================================================
-- PRUEBA 8: PROTECCION DEL ULTIMO ADMINISTRADOR
-- =====================================================

-- Ejecutar por separado cuando exista un solo
-- administrador activo y dentro de una transaccion.

-- START TRANSACTION;

-- UPDATE usuarios
-- SET estado = 'INACTIVO'
-- WHERE nombre_usuario = 'admin_hormiga'
-- AND id_rol = 1 AND estado = 'ACTIVO';

-- ROLLBACK;

-- Resultado esperado: error SQLSTATE 45000.
-- Si aparece el error, ejecutar ROLLBACK si la
-- transaccion sigue abierta.


-- =====================================================
-- PRUEBA 9: PERMISOS DEL USUARIO DE CONEXION
-- =====================================================

-- Ejecutar desde una conexion con hormiga_app, no root.

-- SHOW GRANTS;

-- SELECT * FROM paquetes;

-- CREATE TABLE hormiga_visual.prueba_ddl_bloqueado (
--     id INT
-- );

-- Resultado esperado: error 1142 por falta de permisos.