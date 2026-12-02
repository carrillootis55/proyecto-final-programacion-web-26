<?php

// Recibe una imagen seleccionada en el panel y devuelve su ruta relativa.
require __DIR__ . '/helpers.php';
require __DIR__ . '/db.php';
require __DIR__ . '/imagenes.php';

establecerCabeceras();
if (($_SERVER['REQUEST_METHOD'] ?? 'GET') !== 'POST') responder(['error' => 'Método no permitido.'], 405);
$modulo = $_POST['modulo'] ?? '';
$roles = ['paquetes' => ['admin','gestor_catalogo'], 'fotografos' => ['admin','gestor_catalogo'], 'modelos' => ['admin','gestor_contenido'], 'fotografias' => ['admin','gestor_contenido']];
if (!isset($roles[$modulo])) responder(['error' => 'Módulo inválido.'], 422);
requerirRol($roles[$modulo]);
verificarCSRF();
responder(['ruta' => procesarImagenSubida()], 201);