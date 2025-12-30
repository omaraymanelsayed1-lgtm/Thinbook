<?php
session_start();
header('Content-Type: application/json; charset=utf-8');
require_once 'config/database.php';


$contentType = $_SERVER['HTTP_CONTENT_TYPE'] ?? $_SERVER['CONTENT_TYPE'] ?? '';
if (stripos($contentType, 'application/json') !== false) {
    $raw = file_get_contents('php://input');
    $data = json_decode($raw, true);
    if (is_array($data)) {
        foreach ($data as $k => $v) {
            $_REQUEST[$k] = $v;

            if ($_SERVER['REQUEST_METHOD'] === 'POST') {
                $_POST[$k] = $v;
            }
        }
    }
}

class Auth {
    private $db;
    
    public function __construct() {
        $database = new Database();
        $this->db = $database->getConnection();
    }
    
    public function login($email, $password) {
        $email = $this->db->real_escape_string($email);
        
        $query = "SELECT * FROM users WHERE email = '$email'";
        $result = $this->db->query($query);
        
        if ($result->num_rows === 1) {
            $user = $result->fetch_assoc();
            

            if (password_verify($password, $user['password'])) {
                $_SESSION['user_id'] = $user['id'];
                $_SESSION['user_name'] = $user['name'];
                $_SESSION['user_email'] = $user['email'];
                $_SESSION['user_role'] = $user['role'];
                
                return [
                    'success' => true,
                    'user' => [
                        'id' => $user['id'],
                        'name' => $user['name'],
                        'email' => $user['email'],
                        'role' => $user['role']
                    ]
                ];
            }
        }
        
        return ['success' => false, 'message' => 'Invalid email or password'];
    }
    
    public function register($name, $email, $password, $role = 'reader') {
        $name = $this->db->real_escape_string($name);
        $email = $this->db->real_escape_string($email);
        $role = $this->db->real_escape_string($role);
        

        $checkQuery = "SELECT id FROM users WHERE email = '$email'";
        if ($this->db->query($checkQuery)->num_rows > 0) {
            return ['success' => false, 'message' => 'Email already registered'];
        }
        

        $hashedPassword = password_hash($password, PASSWORD_DEFAULT);
        
        $query = "INSERT INTO users (name, email, password, role) 
                  VALUES ('$name', '$email', '$hashedPassword', '$role')";
        
        if ($this->db->query($query)) {
            return [
                'success' => true,
                'user_id' => $this->db->insert_id,
                'message' => 'Registration successful'
            ];
        }
        
        return ['success' => false, 'message' => 'Registration failed'];
    }
    
    public function logout() {
        session_destroy();
        return ['success' => true];
    }
    
    public function checkAuth() {
        if (isset($_SESSION['user_id'])) {
            return [
                'authenticated' => true,
                'user' => [
                    'id' => $_SESSION['user_id'],
                    'name' => $_SESSION['user_name'],
                    'email' => $_SESSION['user_email'],
                    'role' => $_SESSION['user_role']
                ]
            ];
        }
        return ['authenticated' => false];
    }
    
    public function getUser($id) {
        $id = intval($id);
        $query = "SELECT id, name, email, role, created_at FROM users WHERE id = $id";
        $result = $this->db->query($query);
        
        if ($result->num_rows === 1) {
            return $result->fetch_assoc();
        }
        
        return null;
    }


    public function debugLogin($email, $password) {
        $emailEsc = $this->db->real_escape_string($email);
        $query = "SELECT * FROM users WHERE email = '$emailEsc'";
        $result = $this->db->query($query);

        if (!$result) {
            return ['found' => false, 'error' => $this->db->error];
        }

        if ($result->num_rows === 1) {
            $user = $result->fetch_assoc();
            $hash = $user['password'];
            $pw_ok = password_verify($password, $hash);
            return ['found' => true, 'stored_hash' => $hash, 'password_ok' => $pw_ok];
        }

        return ['found' => false];
    }
    
    public function updateProfile($userId, $name, $email) {
        $userId = intval($userId);
        $name = $this->db->real_escape_string($name);
        $email = $this->db->real_escape_string($email);
        

        $checkQuery = "SELECT id FROM users WHERE email = '$email' AND id != $userId";
        if ($this->db->query($checkQuery)->num_rows > 0) {
            return ['success' => false, 'message' => 'Email already exists'];
        }
        
        $query = "UPDATE users SET name = '$name', email = '$email' WHERE id = $userId";
        
        if ($this->db->query($query)) {

            $_SESSION['user_name'] = $name;
            $_SESSION['user_email'] = $email;
            
            return ['success' => true, 'message' => 'Profile updated'];
        }
        
        return ['success' => false, 'message' => 'Update failed'];
    }
}


try {
    $auth = new Auth();
} catch (\Exception $e) {

    http_response_code(500);
    echo json_encode(['success' => false, 'message' => 'Server error: ' . $e->getMessage()]);
    exit;
}

$action = $_REQUEST['action'] ?? '';

if (!$action) {
    echo json_encode(['success' => false, 'message' => 'No action specified']);
    exit;
}

switch ($action) {
    case 'login':
        if ($_SERVER['REQUEST_METHOD'] !== 'POST') {
            http_response_code(405);
            echo json_encode(['success' => false, 'message' => 'Method Not Allowed']);
            break;
        }
        $email = $_POST['email'] ?? '';
        $password = $_POST['password'] ?? '';
        $resp = $auth->login($email, $password);


        if (isset($_REQUEST['debug']) && $_REQUEST['debug'] == '1') {
            $dbg = $auth->debugLogin($email, $password);
            $resp['_debug'] = $dbg;
        }

        echo json_encode($resp);
        break;

    case 'register':
        if ($_SERVER['REQUEST_METHOD'] !== 'POST') {
            http_response_code(405);
            echo json_encode(['success' => false, 'message' => 'Method Not Allowed']);
            break;
        }
        $name = $_POST['name'] ?? '';
        $email = $_POST['email'] ?? '';
        $password = $_POST['password'] ?? '';
        $role = $_POST['role'] ?? 'reader';
        echo json_encode($auth->register($name, $email, $password, $role));
        break;

    case 'logout':
        if ($_SERVER['REQUEST_METHOD'] !== 'POST') {
            http_response_code(405);
            echo json_encode(['success' => false, 'message' => 'Method Not Allowed']);
            break;
        }
        echo json_encode($auth->logout());
        break;

    case 'check_auth':

        echo json_encode($auth->checkAuth());
        break;

    case 'update_profile':
        if ($_SERVER['REQUEST_METHOD'] !== 'POST') {
            http_response_code(405);
            echo json_encode(['success' => false, 'message' => 'Method Not Allowed']);
            break;
        }
        if (isset($_SESSION['user_id'])) {
            $name = $_POST['name'] ?? '';
            $email = $_POST['email'] ?? '';
            echo json_encode($auth->updateProfile($_SESSION['user_id'], $name, $email));
        } else {
            echo json_encode(['success' => false, 'message' => 'Not authenticated']);
        }
        break;

    default:
        echo json_encode(['success' => false, 'message' => 'Unknown action']);
        break;
}
?>