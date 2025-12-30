<?php
session_start();
require_once '../config/database.php';

header('Content-Type: application/json; charset=utf-8');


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

class AdminAPI {
    private $db;
    
    public function __construct() {
        $database = new Database();
        $this->db = $database->getConnection();
    }
    
    public function getAllUsers() {
        if (!isset($_SESSION['user_role']) || $_SESSION['user_role'] !== 'admin') {
            return ['success' => false, 'message' => 'Unauthorized'];
        }
        
        $query = "SELECT id, name, email, role, created_at FROM users ORDER BY created_at DESC";
        $result = $this->db->query($query);
        
        $users = [];
        while ($row = $result->fetch_assoc()) {
            $users[] = $row;
        }
        
        return ['success' => true, 'users' => $users];
    }
    
    public function updateUser($userId, $data) {
        if (!isset($_SESSION['user_role']) || $_SESSION['user_role'] !== 'admin') {
            return ['success' => false, 'message' => 'Unauthorized'];
        }
        
        $userId = intval($userId);
        $updates = [];
        
        if (isset($data['name'])) {
            $name = $this->db->real_escape_string($data['name']);
            $updates[] = "name = '$name'";
        }
        
        if (isset($data['email'])) {
            $email = $this->db->real_escape_string($data['email']);
            $checkQuery = "SELECT id FROM users WHERE email = '$email' AND id != $userId";
            if ($this->db->query($checkQuery)->num_rows > 0) {
                return ['success' => false, 'message' => 'Email already exists'];
            }
            $updates[] = "email = '$email'";
        }
        
        if (isset($data['role'])) {
            $role = $this->db->real_escape_string($data['role']);
            $updates[] = "role = '$role'";
        }
        
        if (empty($updates)) {
            return ['success' => false, 'message' => 'No updates provided'];
        }
        
        $query = "UPDATE users SET " . implode(', ', $updates) . " WHERE id = $userId";
        
        if ($this->db->query($query)) {
            return ['success' => true, 'message' => 'User updated'];
        }
        
        return ['success' => false, 'message' => 'Update failed'];
    }
    
    // public function deleteUser($userId) {
    //     if (!isset($_SESSION['user_role']) || $_SESSION['user_role'] !== 'admin') {
    //         return ['success' => false, 'message' => 'Unauthorized'];
    //     }
        
    //     $userId = intval($userId);
        

    //     if ($userId === $_SESSION['user_id']) {
    //         return ['success' => false, 'message' => 'Cannot delete yourself'];
    //     }
        
    //     $query = "DELETE FROM users WHERE id = $userId";
        
    //     if ($this->db->query($query)) {
    //         return ['success' => true, 'message' => 'User deleted'];
    //     }
        
    //     return ['success' => false, 'message' => 'Delete failed'];
    // }
    
    public function getStats() {
        if (!isset($_SESSION['user_role']) || $_SESSION['user_role'] !== 'admin') {
            return ['success' => false, 'message' => 'Unauthorized'];
        }
        
        $stats = [];
        

        $userQuery = "SELECT COUNT(*) as count FROM users";
        $userResult = $this->db->query($userQuery);
        $stats['users'] = $userResult->fetch_assoc()['count'];
        

        $bookQuery = "SELECT COUNT(*) as count FROM books";
        $bookResult = $this->db->query($bookQuery);
        $stats['books'] = $bookResult->fetch_assoc()['count'];
        

        $orderQuery = "SELECT COUNT(*) as count FROM orders";
        $orderResult = $this->db->query($orderQuery);
        $stats['orders'] = $orderResult->fetch_assoc()['count'];
        

        $donationQuery = "SELECT COUNT(*) as count FROM donations";
        $donationResult = $this->db->query($donationQuery);
        $stats['donations'] = $donationResult->fetch_assoc()['count'];
        

        $salesQuery = "SELECT SUM(total_amount) as total FROM orders WHERE status = 'delivered'";
        $salesResult = $this->db->query($salesQuery);
        $stats['total_sales'] = $salesResult->fetch_assoc()['total'] ?: 0;
        

        $donationAmountQuery = "SELECT SUM(amount) as total FROM donations WHERE donation_type = 'financial' AND status = 'approved'";
        $donationAmountResult = $this->db->query($donationAmountQuery);
        $stats['total_donations'] = $donationAmountResult->fetch_assoc()['total'] ?: 0;
        
        return ['success' => true, 'stats' => $stats];
    }
}

$api = new AdminAPI();

if ($_SERVER['REQUEST_METHOD'] === 'GET') {
    $action = $_GET['action'] ?? '';
    
    switch($action) {
        case 'get_users':
            echo json_encode($api->getAllUsers());
            break;
            
        case 'get_stats':
            echo json_encode($api->getStats());
            break;
    }
} elseif ($_SERVER['REQUEST_METHOD'] === 'POST') {
    $action = $_POST['action'] ?? '';
    
    switch($action) {
        case 'update_user':
            $userId = $_POST['user_id'] ?? 0;
            $data = [
                'name' => $_POST['name'] ?? null,
                'email' => $_POST['email'] ?? null,
                'role' => $_POST['role'] ?? null
            ];
            echo json_encode($api->updateUser($userId, $data));
            break;
            
        // case 'delete_user':
        //     $userId = $_POST['user_id'] ?? 0;
        //     echo json_encode($api->deleteUser($userId));
        //     break;
    }
}
?>