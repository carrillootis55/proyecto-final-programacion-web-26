<?php
// api/contactos.php actualizado con control de
// acceso por roles (cualquier usuario autenticado: admin, gestor_catalogo, gestor_contenido)

require __DIR__ . '/helpers.php';
require __DIR__ . '/db.php';

establecerCabeceras();

// Obtener el metodo HTTP y el ID
$metodo = $_SERVER['REQUEST_METHOD'] ?? 'GET';
$id = (int) ($_GET['id'] ?? 0);

// Validar los datos recibidos en POST y PUT
function validarContacto($entrada)
{
    if (!is_array($entrada)) {
        responder(['error' => 'JSON no valido'], 400);
    }

    $nombre = trim($entrada['nombre'] ?? '');
    $email = trim($entrada['email'] ?? '');
    $asunto = trim($entrada['asunto'] ?? '');
    $mensaje = trim($entrada['mensaje'] ?? '');


    if (
        mb_strlen($nombre) < 3 ||
        mb_strlen($nombre) > 100 ||
        mb_strlen($email) > 120 ||
        !filter_var($email, FILTER_VALIDATE_EMAIL) ||
        !preg_match('/^[a-z0-9-]{2,40}$/', $asunto) ||
        mb_strlen($mensaje) < 10 ||
        mb_strlen($mensaje) > 10000
    ) {
        responder(['error' => 'Datos invalidos. Verifica nombre (min 3), correo valido, asunto y mensaje (min 10).'], 422);
    }

    return [
        'nombre' => $nombre,
        'email' => $email,
        'asunto' => $asunto,
        'mensaje' => $mensaje
    ];
}

// Solo se permiten los cuatro metodos del CRUD
if (!in_array($metodo, ['GET', 'POST', 'PUT', 'DELETE'], true)) {
    header('Allow: GET, POST, PUT, DELETE');
    responder(['error' => 'Metodo no permitido'], 405);
}

// Consultar, editar y eliminar requieren sesion activa (cualquier rol interno)
if ($metodo !== 'POST') {
    requerirAutenticacion();
}

// Proteccion CSRF para operaciones autenticadas que modifican datos
if ($metodo === 'PUT' || $metodo === 'DELETE') {
    verificarCSRF();
}

// Validar el ID cuando sea necesario
if (
    isset($_GET['id']) &&
    (!ctype_digit((string) $_GET['id']) || $id <= 0)
) {
    responder(['error' => 'ID no valido'], 400);
}

if (($metodo === 'PUT' || $metodo === 'DELETE') && $id <= 0) {
    responder(['error' => 'Se requiere un ID valido'], 400);
}

try {
    $pdo = conectar();

    switch ($metodo) {

        // READ: consultar contactos
        case 'GET':
            if ($id > 0) {
                $stmt = $pdo->prepare('SELECT * FROM contactos WHERE id = :id');
                $stmt->execute(['id' => $id]);
                $contacto = $stmt->fetch();

                if (!$contacto) {
                    responder(['error' => 'Contacto no encontrado'], 404);
                }

                $contacto['id'] = (int) $contacto['id'];
                responder($contacto, 200);
            }

            $stmt = $pdo->prepare('SELECT * FROM contactos ORDER BY id ASC');
            $stmt->execute();
            $contactos = $stmt->fetchAll();

            foreach ($contactos as &$c) {
                $c['id'] = (int) $c['id'];
            }
            unset($c);

            responder($contactos, 200);
            break;

        // CREATE: registrar un nuevo contacto (publico)
        case 'POST':
            $entrada = leerCuerpoJSON();
            $datos = validarContacto($entrada);
            if ($datos['asunto'] !== 'otro') {
                $existe = $pdo->prepare('SELECT id_paquete FROM paquetes WHERE slug=:slug');
                $existe->execute(['slug'=>$datos['asunto']]);
                if (!$existe->fetch()) responder(['error'=>'Selecciona un paquete disponible.'], 422);
            }

            $stmt = $pdo->prepare(
                'INSERT INTO contactos (nombre, email, asunto, mensaje)
                 VALUES (:nombre, :email, :asunto, :mensaje)'
            );
            $stmt->execute($datos);

            $nuevoId = (int) $pdo->lastInsertId();

            $stmt = $pdo->prepare('SELECT * FROM contactos WHERE id = :id');
            $stmt->execute(['id' => $nuevoId]);
            $creado = $stmt->fetch();
            $creado['id'] = (int) $creado['id'];

            responder($creado, 201);
            break;

        // UPDATE: editar un contacto
        case 'PUT':
            $entrada = leerCuerpoJSON();
            $datos = validarContacto($entrada);

            $stmt = $pdo->prepare('SELECT asunto, estado FROM contactos WHERE id = :id');
            $stmt->execute(['id' => $id]);
            $actual = $stmt->fetch();
            if (!$actual) responder(['error' => 'Contacto no encontrado'], 404);
            if ($datos['asunto'] !== 'otro' && $datos['asunto'] !== $actual['asunto']) {
                $existe = $pdo->prepare('SELECT id_paquete FROM paquetes WHERE slug=:slug');
                $existe->execute(['slug'=>$datos['asunto']]);
                if (!$existe->fetch()) responder(['error'=>'Selecciona un paquete disponible.'], 422);
            }
            $estado = $entrada['estado'] ?? $actual['estado'];
            if (!in_array($estado, ['NUEVO','LEIDO','RESPONDIDO'], true)) responder(['error'=>'Estado inválido.'], 422);
            // El procedimiento actualiza la solicitud y valida su estado en MySQL.
            // Si el procedimiento no existe en el hosting (ej. InfinityFree no lo permite), se usa un UPDATE normal.
            $parametros = ['id'=>$id,'estado'=>$estado] + $datos;
            try {
                $stmt = $pdo->prepare('CALL sp_actualizar_contacto(:id,:nombre,:email,:asunto,:mensaje,:estado)');
                $stmt->execute($parametros);
                $stmt->closeCursor();
            } catch (PDOException $e) {
                error_log('[contactos.php] sp_actualizar_contacto no disponible, se usa UPDATE: ' . $e->getMessage());
                $stmt = $pdo->prepare(
                    'UPDATE contactos SET nombre = :nombre, email = :email, asunto = :asunto,
                            mensaje = :mensaje, estado = :estado WHERE id = :id'
                );
                $stmt->execute($parametros);
            }

            $stmt = $pdo->prepare('SELECT * FROM contactos WHERE id = :id');
            $stmt->execute(['id' => $id]);
            $actualizado = $stmt->fetch();
            $actualizado['id'] = (int) $actualizado['id'];

            responder($actualizado, 200);
            break;

        // DELETE: eliminar un contacto
        case 'DELETE':
            $stmt = $pdo->prepare('SELECT id FROM contactos WHERE id = :id');
            $stmt->execute(['id' => $id]);
            if (!$stmt->fetch()) {
                responder(['error' => 'Contacto no encontrado'], 404);
            }

            $stmt = $pdo->prepare('DELETE FROM contactos WHERE id = :id');
            $stmt->execute(['id' => $id]);

            http_response_code(204);
            exit;
    }

} catch (PDOException $e) {
    error_log('[contactos.php] ' . $e->getMessage());
    responder(['error' => 'Error interno del servidor'], 500);
}