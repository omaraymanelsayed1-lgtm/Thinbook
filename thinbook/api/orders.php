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

class OrdersAPI {
    private $db;
    
    public function __construct() {
        $database = new Database();
        $this->db = $database->getConnection();
    }
    
    public function createOrder($userId, $userName, $userEmail, $shippingAddress, $paymentMethod) {
        $this->db->begin_transaction();
        
        try {

            $cartQuery = "SELECT c.*, b.title, b.author, b.price 
                          FROM cart c 
                          JOIN books b ON c.book_id = b.id 
                          WHERE c.user_id = $userId";
            
            $cartResult = $this->db->query($cartQuery);
            
            if ($cartResult->num_rows === 0) {
                return ['success' => false, 'message' => 'Cart is empty'];
            }
            

            $total = 0;
            $cartItems = [];
            
            while ($row = $cartResult->fetch_assoc()) {
                $subtotal = $row['price'] * $row['quantity'];
                $total += $subtotal;
                $cartItems[] = $row;
            }
            

            $total += 5.00;
            

            $userName = $this->db->real_escape_string($userName);
            $userEmail = $this->db->real_escape_string($userEmail);
            $shippingAddress = $this->db->real_escape_string($shippingAddress);
            $paymentMethod = $this->db->real_escape_string($paymentMethod);
            
            $orderQuery = "INSERT INTO orders (user_id, user_name, user_email, shipping_address, total_amount, payment_method) 
                           VALUES ($userId, '$userName', '$userEmail', '$shippingAddress', $total, '$paymentMethod')";
            
            if (!$this->db->query($orderQuery)) {
                throw new Exception('Failed to create order');
            }
            
            $orderId = $this->db->insert_id;
            

            foreach ($cartItems as $item) {
                $bookId = $item['book_id'];
                $quantity = $item['quantity'];
                $price = $item['price'];
                $title = $this->db->real_escape_string($item['title']);
                $author = $this->db->real_escape_string($item['author']);
                

                $itemQuery = "INSERT INTO order_items (order_id, book_id, quantity, price, title, author) 
                              VALUES ($orderId, $bookId, $quantity, $price, '$title', '$author')";
                
                if (!$this->db->query($itemQuery)) {
                    throw new Exception('Failed to create order item');
                }
                

                $updateBookQuery = "UPDATE books SET status = 'sold' WHERE id = $bookId";
                if (!$this->db->query($updateBookQuery)) {
                    throw new Exception('Failed to update book status');
                }
            }
            

            $clearCartQuery = "DELETE FROM cart WHERE user_id = $userId";
            if (!$this->db->query($clearCartQuery)) {
                throw new Exception('Failed to clear cart');
            }
            
            $this->db->commit();
            
            return [
                'success' => true,
                'order_id' => $orderId,
                'total' => $total,
                'message' => 'Order created successfully'
            ];
            
        } catch (Exception $e) {
            $this->db->rollback();
            return ['success' => false, 'message' => $e->getMessage()];
        }
    }
    
    public function getOrders($userId, $role = 'reader') {
        $userId = intval($userId);
        
        if ($role === 'admin') {
            $query = "SELECT * FROM orders ORDER BY created_at DESC";
        } else {
            $query = "SELECT * FROM orders WHERE user_id = $userId ORDER BY created_at DESC";
        }
        
        $result = $this->db->query($query);
        
        $orders = [];
        while ($row = $result->fetch_assoc()) {

            $orderId = $row['id'];
            $itemsQuery = "SELECT * FROM order_items WHERE order_id = $orderId";
            $itemsResult = $this->db->query($itemsQuery);
            
            $items = [];
            while ($item = $itemsResult->fetch_assoc()) {
                $items[] = $item;
            }
            
            $row['items'] = $items;
            $orders[] = $row;
        }
        
        return ['success' => true, 'orders' => $orders];
    }
    
    public function getOrderDetails($orderId, $userId, $role) {
        $orderId = intval($orderId);
        $userId = intval($userId);
        
        $query = "SELECT * FROM orders WHERE id = $orderId";
        
        if ($role !== 'admin') {
            $query .= " AND user_id = $userId";
        }
        
        $result = $this->db->query($query);
        
        if ($result->num_rows === 1) {
            $order = $result->fetch_assoc();
            

            $itemsQuery = "SELECT * FROM order_items WHERE order_id = $orderId";
            $itemsResult = $this->db->query($itemsQuery);
            
            $items = [];
            while ($item = $itemsResult->fetch_assoc()) {
                $items[] = $item;
            }
            
            $order['items'] = $items;
            

            $assignmentQuery = "SELECT * FROM assignments WHERE order_id = $orderId";
            $assignmentResult = $this->db->query($assignmentQuery);
            
            if ($assignmentResult->num_rows > 0) {
                $order['assignment'] = $assignmentResult->fetch_assoc();
            }
            
            return ['success' => true, 'order' => $order];
        }
        
        return ['success' => false, 'message' => 'Order not found'];
    }
    
    public function updateOrderStatus($orderId, $status) {
        $orderId = intval($orderId);
        $status = $this->db->real_escape_string($status);
        
        $query = "UPDATE orders SET status = '$status' WHERE id = $orderId";
        
        if ($this->db->query($query)) {
            return ['success' => true, 'message' => 'Order status updated'];
        }
        
        return ['success' => false, 'message' => 'Update failed'];
    }
}

$api = new OrdersAPI();

if (!isset($_SESSION['user_id'])) {
    echo json_encode(['success' => false, 'message' => 'Not authenticated']);
    exit;
}

$userId = $_SESSION['user_id'];
$userRole = $_SESSION['user_role'];

if ($_SERVER['REQUEST_METHOD'] === 'GET') {
    $action = $_GET['action'] ?? '';
    
    switch($action) {
        case 'get_all':
            echo json_encode($api->getOrders($userId, $userRole));
            break;
            
        case 'get_details':
            $orderId = $_GET['order_id'] ?? 0;
            echo json_encode($api->getOrderDetails($orderId, $userId, $userRole));
            break;
    }
} elseif ($_SERVER['REQUEST_METHOD'] === 'POST') {
    $action = $_POST['action'] ?? '';
    
    switch($action) {
        case 'create':
            $userName = $_POST['name'] ?? '';
            $userEmail = $_POST['email'] ?? '';
            $shippingAddress = $_POST['address'] ?? '';
            $paymentMethod = $_POST['payment_method'] ?? 'Credit Card';
            echo json_encode($api->createOrder($userId, $userName, $userEmail, $shippingAddress, $paymentMethod));
            break;
            
        case 'update_status':
            if ($userRole !== 'admin' && $userRole !== 'volunteer') {
                echo json_encode(['success' => false, 'message' => 'Unauthorized']);
                break;
            }
            $orderId = $_POST['order_id'] ?? 0;
            $status = $_POST['status'] ?? '';
            echo json_encode($api->updateOrderStatus($orderId, $status));
            break;
    }
}
?>