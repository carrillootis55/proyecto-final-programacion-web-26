
<?php

require __DIR__ . '/helpers.php';
require __DIR__ . '/db.php';

// Obtener el metodo HTTP y el ID
$metodo = $_SERVER['REQUEST_METHOD'];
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

    $asuntosPermitidos = [
        'express', 'caminata', 'premium', 'otro'
    ];

    if (
        strlen($nombre) < 3 ||
        strlen($nombre) > 100 ||
        strlen($email) > 150 ||
        !filter_var($email, FILTER_VALIDATE_EMAIL) ||
        !in_array($asunto, $asuntosPermitidos, true) ||
        strlen($mensaje) < 10 ||
        strlen($mensaje) > 10000
    ) {
        responder(['error' => 'Datos invalidos'], 422);
    }

    return [
        'nombre' => $nombre,
        'email' => $email,
        'asunto' => $asunto,
        'mensaje' => $mensaje
    ];
}

// Solo se permiten los cuatro metodos del CRUD
if (!in_array($metodo, ['GET', 'POST', 'PUT', 'DELETE'])) {
    header('Allow: GET, POST, PUT, DELETE');
    responder(['error' => 'Metodo no permitido'], 405);
}

// Consultar, editar y eliminar requieren iniciar sesion
if ($metodo !== 'POST' && !esAdminAutenticado()) {
    responder(['error' => 'Acceso no autorizado'], 401);
}

// Validar el ID cuando sea necesario
if (
    isset($_GET['id']) &&
    (!ctype_digit($_GET['id']) || $id <= 0)
) {
    responder(['error' => 'ID no valido'], 400);
}

if (($metodo === 'PUT' || $metodo === 'DELETE') && $id <= 0) {
    responder(['error' => 'Se requiere un ID valido'], 400);
}

try {

    // Conexion con la base de datos
    $pdo = conectar();

    switch ($metodo) {

        // READ: consultar contactos
        case 'GET':

            // Consultar un contacto por su ID
            if ($id > 0) {

                $stmt = $pdo->prepare(
                    'SELECT * FROM contactos WHERE id = :id'
                );

                $stmt->execute(['id' => $id]);

                $contacto = $stmt->fetch();

                if (!$contacto) {
                    responder(['error' => 'Contacto no encontrado'], 404);
                }

                responder($contacto, 200);
            }

            // Consultar todos los contactos
            $stmt = $pdo->prepare(
                'SELECT * FROM contactos ORDER BY id ASC'
            );

            $stmt->execute();

            $contactos = $stmt->fetchAll();

            responder($contactos, 200);
            break;


        // CREATE: registrar un nuevo contacto
        case 'POST':

            $entrada = json_decode(
                file_get_contents('php://input'), true
            );

            $datos = validarContacto($entrada);

            $stmt = $pdo->prepare(
                'INSERT INTO contactos
                (nombre, email, asunto, mensaje)
                VALUES
                (:nombre, :email, :asunto, :mensaje)'
            );

            $stmt->execute($datos);

            // Obtener el ID generado automaticamente
            $nuevoId = (int) $pdo->lastInsertId();

            // Consultar el contacto recien registrado
            $stmt = $pdo->prepare(
                'SELECT * FROM contactos WHERE id = :id'
            );

            $stmt->execute(['id' => $nuevoId]);

            responder($stmt->fetch(), 201);
            break;


        // UPDATE: editar un contacto
        case 'PUT':

            $entrada = json_decode(
                file_get_contents('php://input'), true
            );

            $datos = validarContacto($entrada);

            // Comprobar que el contacto existe
            $stmt = $pdo->prepare(
                'SELECT id FROM contactos WHERE id = :id'
            );

            $stmt->execute(['id' => $id]);

            if (!$stmt->fetch()) {
                responder(['error' => 'Contacto no encontrado'], 404);
            }

            $datos['id'] = $id;

            $stmt = $pdo->prepare(
                'UPDATE contactos
                SET nombre = :nombre,
                    email = :email,
                    asunto = :asunto,
                    mensaje = :mensaje
                WHERE id = :id'
            );

            $stmt->execute($datos);

            // Consultar el contacto actualizado
            $stmt = $pdo->prepare(
                'SELECT * FROM contactos WHERE id = :id'
            );

            $stmt->execute(['id' => $id]);

            responder($stmt->fetch(), 200);
            break;


        // DELETE: eliminar un contacto
        case 'DELETE':

            $stmt = $pdo->prepare(
                'DELETE FROM contactos WHERE id = :id'
            );

            $stmt->execute(['id' => $id]);

            // Comprobar si se elimino un registro
            if ($stmt->rowCount() === 0) {
                responder(['error' => 'Contacto no encontrado'], 404);
            }

            // Eliminacion exitosa sin contenido
            http_response_code(204);
            exit;
    }

} catch (PDOException $e) {

    error_log($e->getMessage());

    responder([
        'error' => 'Error interno del servidor'
    ], 500);
}
