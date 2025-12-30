<?php session_start(); ?>
<!DOCTYPE html>
<html lang="en">
<head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0">
    <title>ThinBook | Promoting Literacy</title>
    <script src="https://cdn.tailwindcss.com"></script>
    <script src="https://code.jquery.com/jquery-3.6.0.min.js"></script>
    <link rel="stylesheet" href="https://cdnjs.cloudflare.com/ajax/libs/font-awesome/6.4.0/css/all.min.css">
    <style>
        .loader {
            border: 3px solid #f3f3f3;
            border-top: 3px solid #4F46E5;
            border-radius: 50%;
            width: 40px;
            height: 40px;
            animation: spin 1s linear infinite;
        }
        @keyframes spin {
            0% { transform: rotate(0deg); }
            100% { transform: rotate(360deg); }
        }
        .toast {
            position: fixed;
            top: 20px;
            right: 20px;
            padding: 12px 20px;
            border-radius: 8px;
            color: white;
            z-index: 1000;
            animation: slideIn 0.3s ease-out;
            box-shadow: 0 4px 12px rgba(0,0,0,0.15);
        }
        .toast.success { background-color: #10b981; }
        .toast.error { background-color: #ef4444; }
        .toast.info { background-color: #3b82f6; }
        @keyframes slideIn {
            from { transform: translateX(100%); opacity: 0; }
            to { transform: translateX(0); opacity: 1; }
        }
        .book-card {
            transition: all 0.3s ease;
            box-shadow: 0 2px 4px rgba(0,0,0,0.1);
        }
        .book-card:hover {
            transform: translateY(-5px);
            box-shadow: 0 10px 25px rgba(0,0,0,0.15);
        }
        .thinbook-title {
            font-family: 'Impact', sans-serif;
            color: #4F46E5;
            letter-spacing: 1px;
        }
    </style>
</head>
<body class="flex flex-col min-h-screen bg-gray-50">
    
    <nav class="bg-white shadow-md sticky top-0 z-50">
        <div class="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
            <div class="flex justify-between items-center h-16">
                
                <div class="flex items-center">
                    <div class="flex-shrink-0 cursor-pointer" onclick="renderPage('home')">
                        <span class="thinbook-title text-2xl sm:text-3xl italic">ThinBook</span>
                    </div>
                </div>
                
                
                <div class="hidden md:flex items-center space-x-6" id="desktop-nav">
                </div>
                
                
                <div class="flex items-center space-x-4">
                
                    <button onclick="renderPage('cart')" class="relative p-2 text-gray-600 hover:text-indigo-600 transition">
                        <i class="fas fa-shopping-cart text-xl"></i>
                        <span id="cart-count" class="absolute -top-1 -right-1 bg-red-600 text-white text-xs rounded-full h-5 w-5 flex items-center justify-center">0</span>
                    </button>
                    
                
                    <button id="mobile-menu-btn" class="md:hidden p-2 text-gray-600">
                        <i class="fas fa-bars text-xl"></i>
                    </button>
                </div>
            </div>
        </div>
    </nav>
    
    
    <div class="mobile-menu fixed top-0 right-[-100%] w-80 h-full bg-white shadow-lg z-1000 p-6 transition-all duration-300" id="mobile-menu">
        <div class="flex justify-between items-center mb-8">
            <span class="thinbook-title text-2xl">ThinBook</span>
            <button id="close-menu" class="text-gray-600">
                <i class="fas fa-times text-xl"></i>
            </button>
        </div>
        
    
        <div id="mobile-nav-links" class="space-y-4">
        </div>
    </div>
    
    <div class="overlay fixed inset-0 bg-black bg-opacity-50 z-999 hidden" id="overlay"></div>

    
    <main id="main-content" class="flex-grow max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 w-full">
    </main>

    
    <footer class="bg-gray-800 text-white mt-12">
        <div class="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
            <div class="text-center">
                <span class="thinbook-title text-2xl italic">ThinBook</span>
                <p class="text-gray-400 mt-2">Making books accessible and affordable for everyone.</p>
                <div class="mt-6 flex justify-center space-x-6">
                    <a href="#" onclick="renderPage('about')" class="text-gray-400 hover:text-white">About</a>
                    <a href="#" onclick="renderPage('contact')" class="text-gray-400 hover:text-white">Contact</a>
                    <a href="#" onclick="renderPage('donate')" class="text-gray-400 hover:text-white">Donate</a>
                </div>
                <div class="mt-8 pt-8 border-t border-gray-700 text-sm text-gray-500">
                    &copy; 2025 ThinBook Non-Profit Organization. All rights reserved.
                </div>
            </div>
        </div>
    </footer>

    <script src="script.js"></script>
</body>
</html>