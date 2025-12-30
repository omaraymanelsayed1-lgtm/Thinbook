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

class AssignmentsAPI {
    private $db;
    
    public function __construct() {
        $database = new Database();
        $this->db = $database->getConnection();
    }
    
    public function getAvailableOrders() {
        $query = "SELECT o.* FROM orders o 
                  LEFT JOIN assignments a ON o.id = a.order_id 
                  WHERE o.status = 'pending' AND a.id IS NULL 
                  ORDER BY o.created_at ASC";
        
        $result = $this->db->query($query);
        
        $orders = [];
        while ($row = $result->fetch_assoc()) {

            $orderId = $row['id'];
            $itemsQuery = "SELECT COUNT(*) as item_count FROM order_items WHERE order_id = $orderId";
            $itemsResult = $this->db->query($itemsQuery);
            $itemsCount = $itemsResult->fetch_assoc()['item_count'];
            
            $row['item_count'] = $itemsCount;
            $orders[] = $row;
        }
        
        return ['success' => true, 'orders' => $orders];
    }
    
    public function acceptDelivery($orderId, $volunteerId, $volunteerName) {

        $checkQuery = "SELECT id FROM assignments WHERE order_id = $orderId";
        if ($this->db->query($checkQuery)->num_rows > 0) {
            return ['success' => false, 'message' => 'Order already assigned'];
        }
        

        $volunteerName = $this->db->real_escape_string($volunteerName);
        
        $assignmentQuery = "INSERT INTO assignments (order_id, volunteer_id, volunteer_name, status) 
                            VALUES ($orderId, $volunteerId, '$volunteerName', 'assigned')";
        

        $orderQuery = "UPDATE orders SET status = 'assigned' WHERE id = $orderId";
        
        $this->db->begin_transaction();
        
        try {
            if (!$this->db->query($assignmentQuery)) {
                throw new Exception('Failed to create assignment');
            }
            
            if (!$this->db->query($orderQuery)) {
                throw new Exception('Failed to update order');
            }
            
            $this->db->commit();
            return ['success' => true, 'assignment_id' => $this->db->insert_id];
            
        } catch (Exception $e) {
            $this->db->rollback();
            return ['success' => false, 'message' => $e->getMessage()];
        }
    }
    
    public function getVolunteerAssignments($volunteerId, $status = null) {
        $volunteerId = intval($volunteerId);
        
        $query = "SELECT a.*, o.user_name, o.shipping_address, o.total_amount 
                  FROM assignments a 
                  JOIN orders o ON a.order_id = o.id 
                  WHERE a.volunteer_id = $volunteerId";
        
        if ($status) {
            $status = $this->db->real_escape_string($status);
            $query .= " AND a.status = '$status'";
        }
        
        $query .= " ORDER BY a.assigned_at DESC";
        
        $result = $this->db->query($query);
        
        $assignments = [];
        while ($row = $result->fetch_assoc()) {

            $orderId = $row['order_id'];
            $itemsQuery = "SELECT * FROM order_items WHERE order_id = $orderId";
            $itemsResult = $this->db->query($itemsQuery);
            
            $items = [];
            while ($item = $itemsResult->fetch_assoc()) {
                $items[] = $item;
            }
            
            $row['items'] = $items;
            $assignments[] = $row;
        }
        
        return ['success' => true, 'assignments' => $assignments];
    }
    
    public function updateAssignmentStatus($assignmentId, $volunteerId, $status) {
        $assignmentId = intval($assignmentId);
        $volunteerId = intval($volunteerId);
        $status = $this->db->real_escape_string($status);
        

        $verifyQuery = "SELECT id FROM assignments WHERE id = $assignmentId AND volunteer_id = $volunteerId";
        if ($this->db->query($verifyQuery)->num_rows === 0) {
            return ['success' => false, 'message' => 'Assignment not found'];
        }
        
        $query = "UPDATE assignments SET status = '$status'";
        
        if ($status === 'delivered') {
            $query .= ", delivered_at = NOW()";
        }
        
        $query .= " WHERE id = $assignmentId";
        
        if ($this->db->query($query)) {

            if ($status === 'delivered') {
                $this->updateOrderStatusFromAssignment($assignmentId, 'delivered');
            } elseif ($status === 'picked_up') {
                $this->updateOrderStatusFromAssignment($assignmentId, 'picked_up');
            }
            
            return ['success' => true];
        }
        
        return ['success' => false, 'message' => 'Update failed'];
    }
    
    private function updateOrderStatusFromAssignment($assignmentId, $status) {
        $query = "UPDATE orders o 
                  JOIN assignments a ON o.id = a.order_id 
                  SET o.status = '$status' 
                  WHERE a.id = $assignmentId";
        
        $this->db->query($query);
    }
    
    public function getAllAssignments($status = null) {
        if (!isset($_SESSION['user_role']) || $_SESSION['user_role'] !== 'admin') {
            return ['success' => false, 'message' => 'Unauthorized'];
        }
        
        $query = "SELECT a.*, o.user_name, o.shipping_address, o.total_amount 
                  FROM assignments a 
                  JOIN orders o ON a.order_id = o.id";
        
        if ($status) {
            $status = $this->db->real_escape_string($status);
            $query .= " WHERE a.status = '$status'";
        }
        
        $query .= " ORDER BY a.assigned_at DESC";
        
        $result = $this->db->query($query);
        
        $assignments = [];
        while ($row = $result->fetch_assoc()) {
            $assignments[] = $row;
        }
        
        return ['success' => true, 'assignments' => $assignments];
    }
}

$api = new AssignmentsAPI();

if (!isset($_SESSION['user_id'])) {
    echo json_encode(['success' => false, 'message' => 'Not authenticated']);
    exit;
}

$userId = $_SESSION['user_id'];
$userRole = $_SESSION['user_role'];

if ($_SERVER['REQUEST_METHOD'] === 'GET') {
    $action = $_GET['action'] ?? '';
    
    switch($action) {
        case 'available_orders':
            if ($userRole !== 'volunteer') {
                echo json_encode(['success' => false, 'message' => 'Unauthorized']);
                break;
            }
            echo json_encode($api->getAvailableOrders());
            break;
            
        case 'my_assignments':
            if ($userRole !== 'volunteer') {
                echo json_encode(['success' => false, 'message' => 'Unauthorized']);
                break;
            }
            $status = $_GET['status'] ?? null;
            echo json_encode($api->getVolunteerAssignments($userId, $status));
            break;
            
        case 'all_assignments':
            if ($userRole !== 'admin') {
                echo json_encode(['success' => false, 'message' => 'Unauthorized']);
                break;
            }
            $status = $_GET['status'] ?? null;
            echo json_encode($api->getAllAssignments($status));
            break;
    }
} elseif ($_SERVER['REQUEST_METHOD'] === 'POST') {
    $action = $_POST['action'] ?? '';
    
    switch($action) {
        case 'accept':
            if ($userRole !== 'volunteer') {
                echo json_encode(['success' => false, 'message' => 'Unauthorized']);
                break;
            }
            $orderId = $_POST['order_id'] ?? 0;
            $volunteerName = $_SESSION['user_name'];
            echo json_encode($api->acceptDelivery($orderId, $userId, $volunteerName));
            break;
            
        case 'update_status':
            if ($userRole !== 'volunteer' && $userRole !== 'admin') {
                echo json_encode(['success' => false, 'message' => 'Unauthorized']);
                break;
            }
            $assignmentId = $_POST['assignment_id'] ?? 0;
            $status = $_POST['status'] ?? '';
            
            if ($userRole === 'admin') {
                
                $volunteerId = $_POST['volunteer_id'] ?? $userId;
            } else {
                $volunteerId = $userId;
            }
            
            echo json_encode($api->updateAssignmentStatus($assignmentId, $volunteerId, $status));
            break;
    }
}
?>