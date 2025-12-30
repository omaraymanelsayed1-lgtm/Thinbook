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

class DonationsAPI {
    private $db;
    
    public function __construct() {
        $database = new Database();
        $this->db = $database->getConnection();
    }
    
    public function createDonation($data) {
        $userId = isset($_SESSION['user_id']) ? intval($_SESSION['user_id']) : null;
        $userName = isset($_SESSION['user_name']) ? $this->db->real_escape_string($_SESSION['user_name']) : 'Anonymous';
        $donationType = $this->db->real_escape_string($data['type']);
        $status = 'pending';
        
        if ($donationType === 'financial') {
            $amount = floatval($data['amount']);
            $paymentMethod = $this->db->real_escape_string($data['payment_method']);
            
            $query = "INSERT INTO donations (user_id, user_name, donation_type, amount, payment_method, status) 
                      VALUES (" . ($userId ?: 'NULL') . ", '$userName', '$donationType', $amount, '$paymentMethod', '$status')";
        } else {

            $bookTitle = $this->db->real_escape_string($data['book_title']);
            $bookAuthor = $this->db->real_escape_string($data['book_author']);
            $bookCondition = $this->db->real_escape_string($data['book_condition']);
            $pickupAddress = $this->db->real_escape_string($data['pickup_address']);
            $notes = isset($data['notes']) ? $this->db->real_escape_string($data['notes']) : '';
            
            $query = "INSERT INTO donations (user_id, user_name, donation_type, book_title, book_author, book_condition, pickup_address, notes, status) 
                      VALUES (" . ($userId ?: 'NULL') . ", '$userName', '$donationType', '$bookTitle', '$bookAuthor', '$bookCondition', '$pickupAddress', '$notes', '$status')";
        }
        
        if ($this->db->query($query)) {
            return ['success' => true, 'donation_id' => $this->db->insert_id];
        }
        
        return ['success' => false, 'message' => 'Failed to create donation'];
    }
    
    public function getDonations($userId = null, $role = 'reader', $status = null) {
        if ($role === 'admin') {
            $query = "SELECT * FROM donations";
            
            if ($status) {
                $status = $this->db->real_escape_string($status);
                $query .= " WHERE status = '$status'";
            }
            
            $query .= " ORDER BY created_at DESC";
        } else if ($userId) {
            $userId = intval($userId);
            $query = "SELECT * FROM donations WHERE user_id = $userId ORDER BY created_at DESC";
        } else {
            return ['success' => false, 'message' => 'Unauthorized'];
        }
        
        $result = $this->db->query($query);
        
        $donations = [];
        while ($row = $result->fetch_assoc()) {
            $donations[] = $row;
        }
        
        return ['success' => true, 'donations' => $donations];
    }
    
    public function updateDonationStatus($donationId, $status) {
        if (!isset($_SESSION['user_role']) || $_SESSION['user_role'] !== 'admin') {
            return ['success' => false, 'message' => 'Unauthorized'];
        }
        
        $donationId = intval($donationId);
        $status = $this->db->real_escape_string($status);
        
        $query = "UPDATE donations SET status = '$status' WHERE id = $donationId";
        
        if ($this->db->query($query)) {

            if ($status === 'approved') {
                $this->addDonatedBookToInventory($donationId);
            }
            
            return ['success' => true];
        }
        
        return ['success' => false, 'message' => 'Update failed'];
    }
    
    private function addDonatedBookToInventory($donationId) {
        $query = "SELECT * FROM donations WHERE id = $donationId AND donation_type = 'book'";
        $result = $this->db->query($query);
        
        if ($result->num_rows === 1) {
            $donation = $result->fetch_assoc();
            
            $title = $this->db->real_escape_string($donation['book_title']);
            $author = $this->db->real_escape_string($donation['book_author']);
            $condition = $this->db->real_escape_string($donation['book_condition']);
            $price = $this->calculatePriceForCondition($condition);
            
            $bookQuery = "INSERT INTO books (title, author, price, book_condition, description, status) 
                          VALUES ('$title', '$author', $price, '$condition', 'Donated book', 'available')";
            
            $this->db->query($bookQuery);
        }
    }
    
    private function calculatePriceForCondition($condition) {
        $prices = [
            'New' => 24.99,
            'Like New' => 19.99,
            'Good' => 14.99,
            'Fair' => 9.99,
            'Poor' => 4.99
        ];
        
        return $prices[$condition] ?? 9.99;
    }
}

$api = new DonationsAPI();

if ($_SERVER['REQUEST_METHOD'] === 'GET') {
    $userId = isset($_SESSION['user_id']) ? $_SESSION['user_id'] : null;
    $userRole = isset($_SESSION['user_role']) ? $_SESSION['user_role'] : 'reader';
    $status = $_GET['status'] ?? null;
    
    echo json_encode($api->getDonations($userId, $userRole, $status));
} elseif ($_SERVER['REQUEST_METHOD'] === 'POST') {
    $action = $_POST['action'] ?? '';
    
    switch($action) {
        case 'create':
            $donationData = [
                'type' => $_POST['donation_type'] ?? '',
                'amount' => $_POST['amount'] ?? 0,
                'payment_method' => $_POST['payment_method'] ?? '',
                'book_title' => $_POST['book_title'] ?? '',
                'book_author' => $_POST['book_author'] ?? '',
                'book_condition' => $_POST['book_condition'] ?? '',
                'pickup_address' => $_POST['pickup_address'] ?? '',
                'notes' => $_POST['notes'] ?? ''
            ];
            echo json_encode($api->createDonation($donationData));
            break;
            
        case 'update_status':
            $donationId = $_POST['donation_id'] ?? 0;
            $status = $_POST['status'] ?? '';
            echo json_encode($api->updateDonationStatus($donationId, $status));
            break;
    }
}
?>