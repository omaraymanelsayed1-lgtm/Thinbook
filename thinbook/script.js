
let currentUser = null;
let cartItems = [];
let wishlistItems = [];
let allBooks = [];
let allUsers = [];
let allOrders = [];
let allDonations = [];
let allAssignments = [];
let allPendingDonations = [];


const API_BASE = (function() {
    const basePath = window.location.pathname.replace(/\/[^\/]*$/, '/');
    return window.location.origin + basePath;
})();
const API_ENDPOINTS = {
    auth: 'auth.php',
    books: 'api/books.php',
    cart: 'api/cart.php',
    orders: 'api/orders.php',
    wishlist: 'api/wishlist.php',
    donations: 'api/donations.php',
    assignments: 'api/assignments.php',
    admin: 'api/admin.php'
};


function showToast(message, type = 'info', duration = 3000) {
    $('.toast').remove();
    
    const toast = $(`
        <div class="toast ${type}">
            <div class="flex items-center">
                <i class="fas fa-${type === 'success' ? 'check-circle' : type === 'error' ? 'exclamation-circle' : 'info-circle'} mr-2"></i>
                <span>${message}</span>
            </div>
        </div>
    `);
    
    $('body').append(toast);
    
    setTimeout(() => {
        toast.fadeOut(300, () => toast.remove());
    }, duration);
}

function formatPrice(price) {
    return `$${parseFloat(price).toFixed(2)}`;
}

function validateEmail(email) {
    const re = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    return re.test(email);
}

function getFormData(formId) {
    const formData = {};
    $(`#${formId}`).find('input, select, textarea').each(function() {
        const name = $(this).attr('name') || $(this).attr('id');
        if (name) {
            formData[name] = $(this).val();
        }
    });
    return formData;
}


async function apiCall(endpoint, method = 'GET', data = null, isFormData = false) {
    const url = endpoint.includes('http') ? endpoint : new URL(endpoint, API_BASE).toString();

    const options = {
        method: method,
        headers: {},
        credentials: 'same-origin'
    };

    if (!isFormData && data) {
        options.headers['Content-Type'] = 'application/json';
        options.body = JSON.stringify(data);
    } else if (data) {
        options.body = data;
    }

    try {
        showToast('Loading...', 'info', 2000);
        console.debug('API Request:', method, url, data, isFormData);
        const response = await fetch(url, options);

        console.debug('API Response status:', response.status, 'ok:', response.ok, 'headers:', response.headers.get('content-type'));


        const contentType = response.headers.get('content-type') || '';
        let result = null;

        if (contentType.includes('application/json')) {
            result = await response.json();
        } else {
            
            const text = await response.text();
            console.debug('API Response text (non-JSON content-type):', text);
            try {
                result = JSON.parse(text);
            } catch (e) {
                console.debug('Failed to parse JSON from response text', e);
                result = { success: false, message: `Unexpected server response (${response.status})` };
            }
        }

        if (!response.ok) {
            const msg = (result && result.message) ? result.message : `Server returned ${response.status}`;
            showToast(msg || 'Operation failed', 'error');
            return { success: false, message: msg };
        }

        if (result && result.success) {
            return result;
        } else {
            showToast((result && result.message) || 'Operation failed', 'error');
            return { success: false, message: result && result.message };
        }
    } catch (error) {
        console.error('API Error:', error);
        const msg = error && error.message ? error.message : 'Network error';
        showToast(`Network error: ${msg}`, 'error', 5000);
        return { success: false, message: msg };
    }
}


async function checkAuth() {
    const result = await apiCall(API_ENDPOINTS.auth + '?action=check_auth');
    if (result.authenticated) {
        currentUser = result.user;
        await updateCartCount();
        return true;
    }
    return false;
}

async function handleLogin(email, password) {
    const result = await apiCall(API_ENDPOINTS.auth, 'POST', {
        action: 'login',
        email: email,
        password: password
    });
    
    if (result.success) {
        currentUser = result.user;
        await loadInitialData();
        showToast(`Welcome back, ${currentUser.name}!`, 'success');
        

        if (currentUser.role === 'admin') {
            renderPage('admin');
        } else if (currentUser.role === 'volunteer') {
            renderPage('volunteer');
        } else {
            renderPage('home');
        }
        
        return true;
    }
    return false;
}

async function handleRegister(userData) {
    const result = await apiCall(API_ENDPOINTS.auth, 'POST', {
        action: 'register',
        name: userData.name,
        email: userData.email,
        password: userData.password,
        role: userData.role || 'reader'
    });
    
    if (result.success) {
        return await handleLogin(userData.email, userData.password);
    }
    return false;
}

async function updateProfile(name, email) {
    const result = await apiCall(API_ENDPOINTS.auth, 'POST', {
        action: 'update_profile',
        name: name,
        email: email
    });
    
    if (result.success) {
        currentUser.name = name;
        currentUser.email = email;
        showToast('Profile updated successfully!', 'success');
        return true;
    }
    return false;
}

async function logout() {
    const result = await apiCall(API_ENDPOINTS.auth, 'POST', { action: 'logout' });
    
    if (result.success) {
        currentUser = null;
        cartItems = [];
        wishlistItems = [];
        allBooks = [];
        allOrders = [];
        showToast('Logged out successfully', 'info');
        renderPage('home');
        renderNavigation();
        return true;
    }
    return false;
}


async function loadBooks() {
    const result = await apiCall(API_ENDPOINTS.books);
    if (result.success) {
        allBooks = result.books;
        return allBooks;
    }
    return [];
}

async function getBookDetails(bookId) {
    const result = await apiCall(`${API_ENDPOINTS.books}?action=get_book&id=${bookId}`);
    return result.success ? result.book : null;
}

async function addNewBook(bookData) {
    const result = await apiCall(API_ENDPOINTS.books, 'POST', {
        action: 'add_book',
        ...bookData
    });
    
    if (result.success) {
        await loadBooks();
        showToast('New book added successfully!', 'success');
        return true;
    }
    return false;
}


async function getCartItems() {
    if (!currentUser) return [];
    
    const result = await apiCall(`${API_ENDPOINTS.cart}?action=get`);
    if (result.success) {
        cartItems = result.items || [];
        return cartItems;
    }
    return [];
}

async function addToCart(bookId, quantity = 1) {
    if (!currentUser) {
        showToast('Please login to add items to cart', 'error');
        renderPage('login');
        return false;
    }
    
    const result = await apiCall(API_ENDPOINTS.cart, 'POST', {
        action: 'add',
        book_id: bookId,
        quantity: quantity
    });
    
    if (result.success) {
        await updateCartCount();
        const book = allBooks.find(b => b.id == bookId);
        if (book) {
            showToast(`${book.title} added to cart!`, 'success');
        }
        return true;
    }
    return false;
}

async function updateCartItem(bookId, change) {
    if (!currentUser) return;
    
    const cartResult = await getCartItems();
    const item = cartResult.find(item => item.book_id == bookId);
    
    if (item) {
        const newQuantity = parseInt(item.quantity) + change;
        
        if (newQuantity < 1) {
            await removeFromCart(bookId);
        } else {
            const result = await apiCall(API_ENDPOINTS.cart, 'POST', {
                action: 'update',
                book_id: bookId,
                quantity: newQuantity
            });
            
            if (result.success) {
                await renderCartPage();
            }
        }
    }
}

async function removeFromCart(bookId) {
    const result = await apiCall(API_ENDPOINTS.cart, 'POST', {
        action: 'remove',
        book_id: bookId
    });
    
    if (result.success) {
        await updateCartCount();
        await renderCartPage();
    }
}

async function updateCartCount() {
    if (!currentUser) {
        $('#cart-count').text('0');
        return;
    }
    
    const result = await apiCall(`${API_ENDPOINTS.cart}?action=count`);
    if (result.success) {
        $('#cart-count').text(result.count || '0');
    }
}

async function clearCart() {
    const result = await apiCall(API_ENDPOINTS.cart, 'POST', { action: 'clear' });
    if (result.success) {
        cartItems = [];
        await updateCartCount();
    }
}


async function getWishlistItems() {
    if (!currentUser) return [];
    
    const result = await apiCall(`${API_ENDPOINTS.wishlist}?action=get`);
    if (result.success) {
        wishlistItems = result.wishlist || [];
        return wishlistItems;
    }
    return [];
}

async function toggleWishlist(bookId) {
    if (!currentUser) {
        showToast('Please login to use wishlist', 'error');
        renderPage('login');
        return;
    }
    
    const result = await apiCall(API_ENDPOINTS.wishlist, 'POST', {
        action: 'toggle',
        book_id: bookId
    });
    
    if (result.success) {
        const book = allBooks.find(b => b.id == bookId);
        const checkResult = await apiCall(`${API_ENDPOINTS.wishlist}?action=check&book_id=${bookId}`);
        
        if (checkResult.success && book) {
            if (checkResult.in_wishlist) {
                showToast(`${book.title} added to wishlist!`, 'success');
            } else {
                showToast(`${book.title} removed from wishlist`, 'info');
            }
            
            if ($('#main-content').find('[onclick*="toggleWishlist"]').length > 0) {
                await renderBookDetails(bookId);
            }
            
            if (window.currentPage === 'wishlist') {
                await renderWishlistPage();
            }
        }
    }
}

async function isInWishlist(bookId) {
    if (!currentUser) return false;
    
    const result = await apiCall(`${API_ENDPOINTS.wishlist}?action=check&book_id=${bookId}`);
    return result.success ? result.in_wishlist : false;
}


async function createOrder(orderData) {
    const result = await apiCall(API_ENDPOINTS.orders, 'POST', {
        action: 'create',
        ...orderData
    });
    
    if (result.success) {
        await clearCart();
        showToast('Order placed successfully! Thank you for your purchase.', 'success');
        return result.order_id;
    }
    return null;
}

async function getOrders() {
    if (!currentUser) return [];
    
    const result = await apiCall(`${API_ENDPOINTS.orders}?action=get_all`);
    if (result.success) {
        allOrders = result.orders || [];
        return allOrders;
    }
    return [];
}

async function updateOrderStatus(orderId, status) {
    const result = await apiCall(API_ENDPOINTS.orders, 'POST', {
        action: 'update_status',
        order_id: orderId,
        status: status
    });
    
    if (result.success) {
        showToast('Order status updated', 'success');
        return true;
    }
    return false;
}


async function createDonation(donationData) {
    const result = await apiCall(API_ENDPOINTS.donations, 'POST', {
        action: 'create',
        ...donationData
    });
    
    if (result.success) {
        showToast('Thank you for your donation!', 'success');
        return result.donation_id;
    }
    return null;
}

async function getDonations() {
    if (!currentUser) return [];
    
    const result = await apiCall(API_ENDPOINTS.donations);
    if (result.success) {
        allDonations = result.donations || [];
        return allDonations;
    }
    return [];
}

async function getPendingDonations() {
    const result = await apiCall(`${API_ENDPOINTS.donations}?status=pending`);
    if (result.success) {
        allPendingDonations = result.donations || [];
        return allPendingDonations;
    }
    return [];
}

async function approveDonation(donationId) {
    const result = await apiCall(API_ENDPOINTS.donations, 'POST', {
        action: 'update_status',
        donation_id: donationId,
        status: 'approved'
    });
    
    if (result.success) {
        showToast(`Donation #${donationId} approved!`, 'success');
        await renderAdminPage();
    }
}

async function rejectDonation(donationId) {
    const result = await apiCall(API_ENDPOINTS.donations, 'POST', {
        action: 'update_status',
        donation_id: donationId,
        status: 'rejected'
    });
    
    if (result.success) {
        showToast(`Donation #${donationId} rejected`, 'info');
        await renderAdminPage();
    }
}


async function getAvailableOrders() {
    if (!currentUser || currentUser.role !== 'volunteer') return [];
    
    const result = await apiCall(`${API_ENDPOINTS.assignments}?action=available_orders`);
    if (result.success) {
        return result.orders || [];
    }
    return [];
}

async function getVolunteerAssignments() {
    if (!currentUser || currentUser.role !== 'volunteer') return [];
    
    const result = await apiCall(`${API_ENDPOINTS.assignments}?action=my_assignments`);
    if (result.success) {
        allAssignments = result.assignments || [];
        return allAssignments;
    }
    return [];
}

async function acceptDelivery(orderId) {
    const result = await apiCall(API_ENDPOINTS.assignments, 'POST', {
        action: 'accept',
        order_id: orderId
    });
    
    if (result.success) {
        showToast(`Delivery #${orderId} accepted!`, 'success');
        await renderVolunteerPage();
    }
}

async function updateDeliveryStatus(assignmentId, status) {
    const result = await apiCall(API_ENDPOINTS.assignments, 'POST', {
        action: 'update_status',
        assignment_id: assignmentId,
        status: status
    });
    
    if (result.success) {
        const statusText = status === 'picked_up' ? 'Picked Up' : 'Delivered';
        showToast(`Delivery marked as ${statusText}`, 'success');
        await renderVolunteerPage();
    }
}


async function getAllUsers() {
    if (!currentUser || currentUser.role !== 'admin') return [];
    
    const result = await apiCall(`${API_ENDPOINTS.admin}?action=get_users`);
    if (result.success) {
        allUsers = result.users || [];
        return allUsers;
    }
    return [];
}

async function getAdminStats() {
    if (!currentUser || currentUser.role !== 'admin') return null;
    
    const result = await apiCall(`${API_ENDPOINTS.admin}?action=get_stats`);
    return result.success ? result.stats : null;
}

async function editUser(userId) {
    const newRole = prompt('Enter new role (reader/volunteer/admin/donor):');
    if (!newRole) return;
    
    const result = await apiCall(API_ENDPOINTS.admin, 'POST', {
        action: 'update_user',
        user_id: userId,
        role: newRole
    });
    
    if (result.success) {
        showToast('User role updated', 'success');
        await renderAdminPage();
    }
}


async function loadInitialData() {
    if (currentUser) {
        await getCartItems();
        await getWishlistItems();
        await getOrders();
        await getDonations();
        
        if (currentUser.role === 'volunteer') {
            await getVolunteerAssignments();
        }
        
        if (currentUser.role === 'admin') {
            await getAllUsers();
            await getPendingDonations();
            await getAdminStats();
        }
    }
    
    await loadBooks();
}

async function init() {
    const isAuthenticated = await checkAuth();
    
    setupEventListeners();
    
    await loadInitialData();
    
    renderPage('home');
}

function setupEventListeners() {
    $('#mobile-menu-btn').click(openMobileMenu);
    $('#close-menu').click(closeMobileMenu);
    $('#overlay').click(closeMobileMenu);
}


function openMobileMenu() {
    $('#mobile-menu').css('right', '0');
    $('#overlay').show();
}

function closeMobileMenu() {
    $('#mobile-menu').css('right', '-100%');
    $('#overlay').hide();
}


function renderNavigation() {
    const desktopNav = $('#desktop-nav');
    const mobileNav = $('#mobile-nav-links');
    
    let desktopHtml = '';
    let mobileHtml = '';
    
    desktopHtml += `
        <a href="#" class="nav-link text-gray-700 hover:text-indigo-600 font-medium" data-page="home">Home</a>
        <a href="#" class="nav-link text-gray-700 hover:text-indigo-600 font-medium" data-page="donate">Donate</a>
        <a href="#" class="nav-link text-gray-700 hover:text-indigo-600 font-medium" data-page="about">About</a>
    `;
    
    mobileHtml += `
        <a href="#" class="block py-2 text-gray-700 hover:text-indigo-600" data-page="home">Home</a>
        <a href="#" class="block py-2 text-gray-700 hover:text-indigo-600" data-page="donate">Donate</a>
        <a href="#" class="block py-2 text-gray-700 hover:text-indigo-600" data-page="about">About</a>
    `;
    
    if (currentUser) {
        desktopHtml += `
            <a href="#" class="nav-link text-gray-700 hover:text-indigo-600 font-medium" data-page="profile">Profile</a>
            <a href="#" class="nav-link text-gray-700 hover:text-indigo-600 font-medium" data-page="wishlist">Wishlist</a>
        `;
        
        mobileHtml += `
            <a href="#" class="block py-2 text-gray-700 hover:text-indigo-600" data-page="profile">Profile</a>
            <a href="#" class="block py-2 text-gray-700 hover:text-indigo-600" data-page="wishlist">Wishlist</a>
        `;
        
        if (currentUser.role === 'volunteer') {
            desktopHtml += `<a href="#" class="nav-link text-indigo-600 font-bold" data-page="volunteer">Volunteer Panel</a>`;
            mobileHtml += `<a href="#" class="block py-2 text-indigo-600 font-bold" data-page="volunteer">Volunteer Panel</a>`;
        } else if (currentUser.role === 'admin') {
            desktopHtml += `<a href="#" class="nav-link text-indigo-600 font-bold" data-page="admin">Admin Panel</a>`;
            mobileHtml += `<a href="#" class="block py-2 text-indigo-600 font-bold" data-page="admin">Admin Panel</a>`;
        }
        
        desktopHtml += `<button class="logout-btn text-red-600 hover:text-red-800 font-medium">Logout</button>`;
        mobileHtml += `<button class="logout-btn block w-full text-left py-2 text-red-600 hover:text-red-800">Logout</button>`;
    } else {
        desktopHtml += `<a href="#" class="nav-link bg-indigo-600 text-white px-4 py-2 rounded-lg font-medium hover:bg-indigo-700 transition" data-page="login">Login / Register</a>`;
        mobileHtml += `<a href="#" class="block bg-indigo-600 text-white px-4 py-2 rounded-lg text-center font-medium hover:bg-indigo-700 transition" data-page="login">Login / Register</a>`;
    }
    
    desktopNav.html(desktopHtml);
    mobileNav.html(mobileHtml);
    
    $('.nav-link').off('click').on('click', function(e) {
        e.preventDefault();
        const page = $(this).data('page');
        renderPage(page);
        closeMobileMenu();
    });
    
    $('.logout-btn').off('click').on('click', function(e) {
        e.preventDefault();
        logout();
        closeMobileMenu();
    });
}


let currentPage = 'home';

async function renderPage(page, param = null) {
    currentPage = page;
    const mainContent = $('#main-content');
    mainContent.html(`<div class="flex justify-center items-center h-64"><div class="loader"></div></div>`);
    
    window.scrollTo({ top: 0, behavior: 'smooth' });
    
    const protectedPages = ['profile', 'wishlist', 'cart', 'checkout', 'volunteer', 'admin'];
    if (protectedPages.includes(page) && !currentUser) {
        showToast('Please login to access this page', 'error');
        return renderPage('login');
    }
    
    if (page === 'admin' && (!currentUser || currentUser.role !== 'admin')) {
        showToast('Admin access required', 'error');
        return renderPage('home');
    }
    
    if (page === 'volunteer' && (!currentUser || currentUser.role !== 'volunteer')) {
        showToast('Volunteer access required', 'error');
        return renderPage('home');
    }
    
    try {
        switch(page) {
            case 'home':
                await renderHomePage();
                break;
            case 'book-details':
                await renderBookDetails(param);
                break;
            case 'cart':
                await renderCartPage();
                break;
            case 'checkout':
                await renderCheckoutPage();
                break;
            case 'donate':
                await renderDonatePage();
                break;
            case 'login':
                renderLoginPage();
                break;
            case 'register':
                renderRegisterPage();
                break;
            case 'profile':
                await renderProfilePage();
                break;
            case 'wishlist':
                await renderWishlistPage();
                break;
            case 'volunteer':
                await renderVolunteerPage();
                break;
            case 'admin':
                await renderAdminPage();
                break;
            case 'about':
                renderAboutPage();
                break;
            case 'contact':
                renderContactPage();
                break;
            default:
                await renderHomePage();
        }
    } catch (error) {
        console.error('Error rendering page:', error);
        mainContent.html(`
            <div class="text-center py-20">
                <i class="fas fa-exclamation-triangle text-4xl text-red-500 mb-4"></i>
                <h2 class="text-2xl font-bold text-gray-700">Error loading page</h2>
                <button onclick="renderPage('home')" class="mt-4 bg-indigo-600 text-white px-4 py-2 rounded-lg hover:bg-indigo-700">Go Home</button>
            </div>
        `);
    }
    
    renderNavigation();
}


async function renderHomePage() {
    await loadBooks();
    
    const html = `
        <div class="mb-8">
            <h1 class="text-3xl font-bold text-gray-900 mb-2">Welcome to ThinBook</h1>
            <p class="text-gray-600">Discover affordable books and support literacy</p>
        </div>
        
        <div class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
            ${allBooks.filter(book => book.status === 'available').map(book => `
                <div class="book-card bg-white rounded-lg overflow-hidden shadow">
                    <div class="relative h-64 overflow-hidden cursor-pointer" onclick="renderPage('book-details', ${book.id})">
                        <img src="${book.cover_url}" alt="${book.title}"
                             class="w-full h-full object-cover hover:scale-105 transition-transform duration-300">
                    </div>
                    <div class="p-4">
                        <h3 class="font-bold text-lg text-gray-900 truncate">${book.title}</h3>
                        <p class="text-gray-600 text-sm mt-1">by ${book.author}</p>
                        <div class="flex justify-between items-center mt-4">
                            <span class="text-xl font-bold text-indigo-600">${formatPrice(book.price)}</span>
                            <span class="text-xs px-2 py-1 bg-gray-100 text-gray-600 rounded">${book.book_condition}</span>
                        </div>
                        <button onclick="event.stopPropagation(); addToCart(${book.id})" 
                                class="w-full mt-4 bg-indigo-600 text-white py-2 rounded-lg font-medium hover:bg-indigo-700 transition">
                            <i class="fas fa-cart-plus mr-2"></i>Add to Cart
                        </button>
                    </div>
                </div>
            `).join('')}
        </div>
    `;
    
    $('#main-content').html(html);
}

async function renderBookDetails(bookId) {
    const book = await getBookDetails(bookId);
    if (!book) {
        $('#main-content').html(`
            <div class="text-center py-20">
                <h2 class="text-2xl font-bold text-gray-700">Book not found</h2>
                <button onclick="renderPage('home')" class="mt-4 bg-indigo-600 text-white px-4 py-2 rounded-lg hover:bg-indigo-700">Browse Books</button>
            </div>
        `);
        return;
    }
    
    const inWishlist = await isInWishlist(bookId);
    
    const html = `
        <div class="max-w-6xl mx-auto">
            <button onclick="renderPage('home')" class="mb-6 text-indigo-600 hover:text-indigo-800">
                <i class="fas fa-arrow-left mr-2"></i>Back to Books
            </button>
            
            <div class="bg-white rounded-xl shadow-lg overflow-hidden">
                <div class="md:flex">
                    <div class="md:w-1/3 p-8 bg-gray-50 flex items-center justify-center">
                        <img src="${book.cover_url}" alt="${book.title}" class="rounded-lg shadow-lg max-h-96">
                    </div>
                    
                    <div class="md:w-2/3 p-8">
                        <div class="flex justify-between items-start">
                            <div>
                                <h1 class="text-3xl font-bold text-gray-900">${book.title}</h1>
                                <p class="text-xl text-gray-600 mt-2">by ${book.author}</p>
                            </div>
                            <div class="text-right">
                                <div class="text-3xl font-bold text-indigo-600">${formatPrice(book.price)}</div>
                                <span class="inline-block mt-2 px-3 py-1 bg-green-100 text-green-800 text-sm font-semibold rounded-full">
                                    ${book.status === 'available' ? 'In Stock' : 'Out of Stock'}
                                </span>
                            </div>
                        </div>
                        
                        <div class="mt-8 space-y-4">
                            <div>
                                <span class="font-semibold text-gray-700">Condition:</span>
                                <span class="ml-2 px-3 py-1 bg-gray-100 text-gray-800 rounded-full text-sm">${book.book_condition}</span>
                            </div>
                            
                            <div>
                                <span class="font-semibold text-gray-700">Description:</span>
                                <p class="mt-2 text-gray-600 leading-relaxed">${book.description}</p>
                            </div>
                        </div>
                        
                        <div class="mt-8 flex space-x-4">
                            <button onclick="addToCart(${book.id})" 
                                    class="flex-1 bg-indigo-600 text-white py-3 rounded-lg font-bold hover:bg-indigo-700 transition flex items-center justify-center">
                                <i class="fas fa-cart-plus mr-2"></i>Add to Cart
                            </button>
                            
                            <button onclick="toggleWishlist(${book.id})" 
                                    class="px-6 border ${inWishlist ? 'border-red-500 text-red-500' : 'border-gray-300 text-gray-400'} rounded-lg hover:border-red-500 hover:text-red-500 transition">
                                <i class="fas fa-heart ${inWishlist ? 'text-red-500' : ''}"></i>
                            </button>
                        </div>
                        
                        ${book.video_id ? `
                        <div class="mt-8">
                            <h3 class="text-xl font-bold text-gray-900 mb-4">Book Summary Video</h3>
                            <div class="aspect-w-16 aspect-h-9">
                                <iframe src="https://www.youtube.com/embed/${book.video_id}" 
                                        class="w-full h-64 rounded-lg"
                                        frameborder="0"
                                        allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                                        allowfullscreen>
                                </iframe>
                            </div>
                        </div>
                        ` : ''}
                    </div>
                </div>
            </div>
        </div>
    `;
    
    $('#main-content').html(html);
}

async function renderCartPage() {
    const cartItems = await getCartItems();
    
    if (cartItems.length === 0) {
        $('#main-content').html(`
            <div class="text-center py-20">
                <i class="fas fa-shopping-cart text-4xl text-gray-400 mb-4"></i>
                <h2 class="text-2xl font-bold text-gray-700">Your cart is empty</h2>
                <p class="text-gray-600 mt-2">Add some books to get started!</p>
                <button onclick="renderPage('home')" class="mt-4 bg-indigo-600 text-white px-6 py-3 rounded-lg font-medium hover:bg-indigo-700">
                    Browse Books
                </button>
            </div>
        `);
        return;
    }
    
    let total = 0;
    const cartHtml = cartItems.map(item => {
        const subtotal = parseFloat(item.price) * parseInt(item.quantity);
        total += subtotal;
        
        return `
            <div class="bg-white p-4 rounded-lg shadow-sm border flex flex-col sm:flex-row sm:items-center gap-4">
                <img src="${item.cover_url}" alt="${item.title}" class="w-24 h-32 object-cover rounded">
                <div class="flex-grow">
                    <h4 class="font-bold text-lg">${item.title}</h4>
                    <p class="text-gray-600">by ${item.author}</p>
                    <p class="text-indigo-600 font-bold mt-2">${formatPrice(item.price)}</p>
                </div>
                <div class="flex items-center space-x-4">
                    <div class="flex items-center border rounded">
                        <button onclick="updateCartItem(${item.book_id}, -1)" class="px-3 py-1 hover:bg-gray-100">-</button>
                        <span class="px-4 py-1">${item.quantity}</span>
                        <button onclick="updateCartItem(${item.book_id}, 1)" class="px-3 py-1 hover:bg-gray-100">+</button>
                    </div>
                    <button onclick="removeFromCart(${item.book_id})" class="text-red-600 hover:text-red-800">
                        <i class="fas fa-trash"></i>
                    </button>
                </div>
            </div>
        `;
    }).join('');
    
    $('#main-content').html(`
        <div class="max-w-6xl mx-auto">
            <h1 class="text-3xl font-bold text-gray-900 mb-8">Shopping Cart</h1>
            
            <div class="lg:flex gap-8">
                <div class="lg:w-2/3 space-y-4">
                    ${cartHtml}
                </div>
                
                <div class="lg:w-1/3 mt-8 lg:mt-0">
                    <div class="bg-white p-6 rounded-xl shadow-lg sticky top-24">
                        <h3 class="text-xl font-bold text-gray-900 mb-6">Order Summary</h3>
                        
                        <div class="space-y-3">
                            <div class="flex justify-between">
                                <span>Subtotal</span>
                                <span>${formatPrice(total)}</span>
                            </div>
                            <div class="flex justify-between">
                                <span>Shipping</span>
                                <span>${formatPrice(5.00)}</span>
                            </div>
                            <div class="border-t pt-3"></div>
                            <div class="flex justify-between text-xl font-bold">
                                <span>Total</span>
                                <span>${formatPrice(total + 5)}</span>
                            </div>
                        </div>
                        
                        <button onclick="renderPage('checkout')" 
                                class="w-full mt-6 bg-green-600 text-white py-3 rounded-lg font-bold hover:bg-green-700 transition">
                            Proceed to Checkout
                        </button>
                        
                        <button onclick="renderPage('home')" 
                                class="w-full mt-4 border border-indigo-600 text-indigo-600 py-3 rounded-lg font-medium hover:bg-indigo-50 transition">
                            Continue Shopping
                        </button>
                    </div>
                </div>
            </div>
        </div>
    `);
}

async function renderCheckoutPage() {
    const cartItems = await getCartItems();
    
    if (cartItems.length === 0) {
        showToast('Your cart is empty', 'error');
        renderPage('cart');
        return;
    }
    
    let total = 0;
    cartItems.forEach(item => {
        total += parseFloat(item.price) * parseInt(item.quantity);
    });
    total += 5.00;
    
    $('#main-content').html(`
        <div class="max-w-4xl mx-auto">
            <h1 class="text-3xl font-bold text-gray-900 mb-8">Checkout</h1>
            
            <div class="bg-white rounded-xl shadow-lg p-6">
                <form id="checkout-form">
                    <div class="grid md:grid-cols-2 gap-6">
                        <!-- Shipping Information -->
                        <div>
                            <h3 class="text-xl font-bold text-gray-900 mb-4">Shipping Information</h3>
                            <div class="space-y-4">
                                <div>
                                    <label class="block text-sm font-medium text-gray-700 mb-1">Full Name *</label>
                                    <input type="text" id="checkout-name" required 
                                           class="w-full border rounded-lg px-4 py-2 focus:ring-2 focus:ring-indigo-500 focus:border-indigo-500"
                                           value="${currentUser ? currentUser.name : ''}">
                                </div>
                                <div>
                                    <label class="block text-sm font-medium text-gray-700 mb-1">Email *</label>
                                    <input type="email" id="checkout-email" required 
                                           class="w-full border rounded-lg px-4 py-2 focus:ring-2 focus:ring-indigo-500 focus:border-indigo-500"
                                           value="${currentUser ? currentUser.email : ''}">
                                </div>
                                <div>
                                    <label class="block text-sm font-medium text-gray-700 mb-1">Address *</label>
                                    <textarea id="checkout-address" required rows="3"
                                              class="w-full border rounded-lg px-4 py-2 focus:ring-2 focus:ring-indigo-500 focus:border-indigo-500"></textarea>
                                </div>
                            </div>
                        </div>
                        
                        <!-- Payment Information -->
                        <div>
                            <h3 class="text-xl font-bold text-gray-900 mb-4">Payment Details</h3>
                            <div class="space-y-4">
                                <div>
                                    <label class="block text-sm font-medium text-gray-700 mb-1">Card Number *</label>
                                    <input type="text" id="checkout-card" placeholder="1234 5678 9012 3456" required 
                                           class="w-full border rounded-lg px-4 py-2 focus:ring-2 focus:ring-indigo-500 focus:border-indigo-500">
                                </div>
                                <div class="grid grid-cols-2 gap-4">
                                    <div>
                                        <label class="block text-sm font-medium text-gray-700 mb-1">Expiry Date *</label>
                                        <input type="text" id="checkout-expiry" placeholder="MM/YY" required 
                                               class="w-full border rounded-lg px-4 py-2 focus:ring-2 focus:ring-indigo-500 focus:border-indigo-500">
                                    </div>
                                    <div>
                                        <label class="block text-sm font-medium text-gray-700 mb-1">CVV *</label>
                                        <input type="text" id="checkout-cvv" placeholder="123" required 
                                               class="w-full border rounded-lg px-4 py-2 focus:ring-2 focus:ring-indigo-500 focus:border-indigo-500">
                                    </div>
                                </div>
                            </div>
                            
                            <!-- Order Summary -->
                            <div class="mt-8 p-4 bg-gray-50 rounded-lg">
                                <h4 class="font-bold text-gray-900 mb-3">Order Summary</h4>
                                ${cartItems.map(item => `
                                    <div class="flex justify-between text-sm mb-2">
                                        <span>${item.title} x${item.quantity}</span>
                                        <span>${formatPrice(item.price * item.quantity)}</span>
                                    </div>
                                `).join('')}
                                <div class="border-t pt-3 mt-3">
                                    <div class="flex justify-between font-bold">
                                        <span>Total</span>
                                        <span>${formatPrice(total)}</span>
                                    </div>
                                </div>
                            </div>
                        </div>
                    </div>
                    
                    <div class="mt-8">
                        <button type="submit" 
                                class="w-full bg-green-600 text-white py-3 rounded-lg font-bold hover:bg-green-700 transition">
                            <i class="fas fa-lock mr-2"></i>Place Order (${formatPrice(total)})
                        </button>
                    </div>
                </form>
            </div>
        </div>
    `);
    
    $('#checkout-form').on('submit', async function(e) {
        e.preventDefault();
        
        const name = $('#checkout-name').val();
        const email = $('#checkout-email').val();
        const address = $('#checkout-address').val();
        const card = $('#checkout-card').val();
        
        if (!name || !email || !address || !card) {
            showToast('Please fill all required fields', 'error');
            return;
        }
        
        if (!validateEmail(email)) {
            showToast('Please enter a valid email', 'error');
            return;
        }
        
        showToast('Processing your order...', 'info');
        
        try {
            const orderId = await createOrder({
                name: name,
                email: email,
                address: address,
                payment_method: 'Credit Card'
            });
            
            if (orderId) {
                showToast('Order placed successfully! Thank you for your purchase.', 'success');
                setTimeout(() => {
                    renderPage('home');
                }, 2000);
            }
        } catch (error) {
            showToast('Failed to place order', 'error');
        }
    });
}

function renderLoginPage() {
    $('#main-content').html(`
        <div class="max-w-md mx-auto">
            <div class="bg-white rounded-xl shadow-lg p-8">
                <h2 class="text-3xl font-bold text-center text-gray-900 mb-2">Welcome Back</h2>
                <p class="text-gray-600 text-center mb-8">Sign in to your account</p>
                
                <form id="login-form">
                    <div class="space-y-4">
                        <div>
                            <label class="block text-sm font-medium text-gray-700 mb-1">Email Address *</label>
                            <input type="email" id="login-email" required
                                   class="w-full border rounded-lg px-4 py-3 focus:ring-2 focus:ring-indigo-500 focus:border-indigo-500"
                                   placeholder="Enter your email">
                        </div>
                        
                        <div>
                            <label class="block text-sm font-medium text-gray-700 mb-1">Password *</label>
                            <input type="password" id="login-password" required
                                   class="w-full border rounded-lg px-4 py-3 focus:ring-2 focus:ring-indigo-500 focus:border-indigo-500"
                                   placeholder="Enter your password">
                        </div>
                    </div>
                    
                    <button type="submit" 
                            class="w-full mt-6 bg-indigo-600 text-white py-3 rounded-lg font-bold hover:bg-indigo-700 transition">
                        Sign In
                    </button>
                </form>
                
                <div class="mt-6 text-center">
                    <p class="text-gray-600">Don't have an account? 
                        <a href="#" onclick="renderPage('register')" class="text-indigo-600 hover:text-indigo-800 font-medium">Sign up</a>
                    </p>
                </div>
                
                <div class="mt-8 pt-8 border-t border-gray-200">
                    <p class="text-sm text-gray-500 text-center mb-3">Demo Accounts:</p>
                    <div class="grid grid-cols-3 gap-2 text-xs">
                        <button onclick="demoLogin('reader@thinbook.org', 'password123')" 
                                class="bg-gray-100 text-gray-700 py-2 rounded hover:bg-gray-200 transition">Reader</button>
                        <button onclick="demoLogin('volunteer@thinbook.org', 'password123')" 
                                class="bg-blue-100 text-blue-700 py-2 rounded hover:bg-blue-200 transition">Volunteer</button>
                        <button onclick="demoLogin('admin@thinbook.org', 'password123')" 
                                class="bg-purple-100 text-purple-700 py-2 rounded hover:bg-purple-200 transition">Admin</button>
                    </div>
                </div>
            </div>
        </div>
    `);
    
    $('#login-form').on('submit', async function(e) {
        e.preventDefault();
        
        const email = $('#login-email').val();
        const password = $('#login-password').val();
        
        if (!validateEmail(email)) {
            showToast('Please enter a valid email', 'error');
            return;
        }
        
        if (password.length < 6) {
            showToast('Password must be at least 6 characters', 'error');
            return;
        }
        
        await handleLogin(email, password);
    });
}

function renderRegisterPage() {
    $('#main-content').html(`
        <div class="max-w-md mx-auto">
            <div class="bg-white rounded-xl shadow-lg p-8">
                <h2 class="text-3xl font-bold text-center text-gray-900 mb-2">Create Account</h2>
                <p class="text-gray-600 text-center mb-8">Join ThinBook today</p>
                
                <form id="register-form">
                    <div class="space-y-4">
                        <div>
                            <label class="block text-sm font-medium text-gray-700 mb-1">Full Name *</label>
                            <input type="text" id="register-name" required
                                   class="w-full border rounded-lg px-4 py-3 focus:ring-2 focus:ring-indigo-500 focus:border-indigo-500"
                                   placeholder="Enter your full name">
                        </div>
                        
                        <div>
                            <label class="block text-sm font-medium text-gray-700 mb-1">Email Address *</label>
                            <input type="email" id="register-email" required
                                   class="w-full border rounded-lg px-4 py-3 focus:ring-2 focus:ring-indigo-500 focus:border-indigo-500"
                                   placeholder="Enter your email">
                        </div>
                        
                        <div>
                            <label class="block text-sm font-medium text-gray-700 mb-1">Password *</label>
                            <input type="password" id="register-password" required
                                   class="w-full border rounded-lg px-4 py-3 focus:ring-2 focus:ring-indigo-500 focus:border-indigo-500"
                                   placeholder="Create a password (min. 6 characters)">
                        </div>
                        
                        <div>
                            <label class="block text-sm font-medium text-gray-700 mb-1">Role</label>
                            <select id="register-role" 
                                    class="w-full border rounded-lg px-4 py-3 focus:ring-2 focus:ring-indigo-500 focus:border-indigo-500">
                                <option value="reader">Reader</option>
                                <option value="volunteer">Volunteer</option>
                                <option value="donor">Donor</option>
                            </select>
                        </div>
                    </div>
                    
                    <button type="submit" 
                            class="w-full mt-6 bg-indigo-600 text-white py-3 rounded-lg font-bold hover:bg-indigo-700 transition">
                        Create Account
                    </button>
                </form>
                
                <div class="mt-6 text-center">
                    <p class="text-gray-600">Already have an account? 
                        <a href="#" onclick="renderPage('login')" class="text-indigo-600 hover:text-indigo-800 font-medium">Sign in</a>
                    </p>
                </div>
            </div>
        </div>
    `);
    
    $('#register-form').on('submit', async function(e) {
        e.preventDefault();
        
        const userData = {
            name: $('#register-name').val(),
            email: $('#register-email').val(),
            password: $('#register-password').val(),
            role: $('#register-role').val()
        };
        
        if (!userData.name || !userData.email || !userData.password) {
            showToast('Please fill all required fields', 'error');
            return;
        }
        
        if (!validateEmail(userData.email)) {
            showToast('Please enter a valid email', 'error');
            return;
        }
        
        if (userData.password.length < 6) {
            showToast('Password must be at least 6 characters', 'error');
            return;
        }
        
        await handleRegister(userData);
    });
}

async function renderProfilePage() {
    const userOrders = await getOrders();
    
    $('#main-content').html(`
        <div class="max-w-4xl mx-auto">
            <h1 class="text-3xl font-bold text-gray-900 mb-8">My Profile</h1>
            
            <div class="grid md:grid-cols-3 gap-8">
                <!-- Profile Info -->
                <div class="md:col-span-1">
                    <div class="bg-white rounded-xl shadow-lg p-6">
                        <div class="text-center">
                            <div class="w-24 h-24 bg-indigo-100 rounded-full flex items-center justify-center text-indigo-700 text-3xl font-bold mx-auto mb-4">
                                ${currentUser.name.charAt(0)}
                            </div>
                            <h3 class="text-xl font-bold text-gray-900">${currentUser.name}</h3>
                            <p class="text-gray-600 mt-1">${currentUser.email}</p>
                            <span class="inline-block mt-2 px-3 py-1 bg-indigo-100 text-indigo-700 text-sm font-semibold rounded-full">
                                ${currentUser.role.charAt(0).toUpperCase() + currentUser.role.slice(1)}
                            </span>
                        </div>
                        
                        <div class="mt-8">
                            <h4 class="font-bold text-gray-900 mb-4">Quick Stats</h4>
                            <div class="space-y-3">
                                <div class="flex justify-between">
                                    <span class="text-gray-600">Orders</span>
                                    <span class="font-bold">${userOrders.length}</span>
                                </div>
                                <div class="flex justify-between">
                                    <span class="text-gray-600">Wishlist</span>
                                    <span class="font-bold">${wishlistItems.length}</span>
                                </div>
                                <div class="flex justify-between">
                                    <span class="text-gray-600">Member Since</span>
                                    <span class="font-bold">${new Date().toLocaleDateString()}</span>
                                </div>
                            </div>
                        </div>
                    </div>
                </div>
                
                <!-- Edit Profile & Orders -->
                <div class="md:col-span-2 space-y-8">
                    <!-- Edit Profile -->
                    <div class="bg-white rounded-xl shadow-lg p-6">
                        <h3 class="text-xl font-bold text-gray-900 mb-4">Edit Profile</h3>
                        <form id="profile-form">
                            <div class="space-y-4">
                                <div>
                                    <label class="block text-sm font-medium text-gray-700 mb-1">Full Name</label>
                                    <input type="text" id="profile-name" 
                                           class="w-full border rounded-lg px-4 py-2"
                                           value="${currentUser.name}">
                                </div>
                                <div>
                                    <label class="block text-sm font-medium text-gray-700 mb-1">Email</label>
                                    <input type="email" id="profile-email" 
                                           class="w-full border rounded-lg px-4 py-2"
                                           value="${currentUser.email}">
                                </div>
                            </div>
                            <button type="submit" 
                                    class="mt-6 bg-indigo-600 text-white px-6 py-2 rounded-lg font-medium hover:bg-indigo-700 transition">
                                Save Changes
                            </button>
                        </form>
                    </div>
                    
                    <!-- Order History -->
                    <div class="bg-white rounded-xl shadow-lg p-6">
                        <h3 class="text-xl font-bold text-gray-900 mb-4">Order History</h3>
                        ${userOrders.length > 0 ? `
                            <div class="space-y-4">
                                ${userOrders.map(order => `
                                    <div class="border rounded-lg p-4">
                                        <div class="flex justify-between items-center mb-2">
                                            <div>
                                                <h4 class="font-bold text-gray-900">Order #${order.id}</h4>
                                                <p class="text-sm text-gray-600">${new Date(order.created_at).toLocaleDateString()}</p>
                                            </div>
                                            <span class="px-2 py-1 ${order.status === 'delivered' ? 'bg-green-100 text-green-800' : order.status === 'pending' ? 'bg-yellow-100 text-yellow-800' : 'bg-blue-100 text-blue-800'} text-xs font-bold rounded">${order.status}</span>
                                        </div>
                                        <div class="text-sm text-gray-600 mb-2">${order.items ? order.items.length : 0} item(s)</div>
                                        <div class="flex justify-between font-bold">
                                            <span>Total</span>
                                            <span>${formatPrice(order.total_amount)}</span>
                                        </div>
                                    </div>
                                `).join('')}
                            </div>
                        ` : `
                            <div class="text-center py-8">
                                <i class="fas fa-shopping-bag text-4xl text-gray-300 mb-4"></i>
                                <p class="text-gray-500">No orders yet</p>
                                <button onclick="renderPage('home')" 
                                        class="mt-4 text-indigo-600 hover:text-indigo-800 font-medium">
                                    Start Shopping
                                </button>
                            </div>
                        `}
                    </div>
                </div>
            </div>
        </div>
    `);
    
    $('#profile-form').on('submit', async function(e) {
        e.preventDefault();
        
        const name = $('#profile-name').val();
        const email = $('#profile-email').val();
        
        if (!name || !email) {
            showToast('Please fill required fields', 'error');
            return;
        }
        
        if (!validateEmail(email)) {
            showToast('Please enter a valid email', 'error');
            return;
        }
        
        await updateProfile(name, email);
        await renderProfilePage();
    });
}

async function renderWishlistPage() {
    const wishlistBooks = await getWishlistItems();
    
    $('#main-content').html(`
        <div class="max-w-6xl mx-auto">
            <h1 class="text-3xl font-bold text-gray-900 mb-8">My Wishlist</h1>
            
            ${wishlistBooks.length > 0 ? `
                <div class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6">
                    ${wishlistBooks.map(item => `
                        <div class="book-card bg-white rounded-lg overflow-hidden shadow">
                            <div class="relative h-64 overflow-hidden cursor-pointer" onclick="renderPage('book-details', ${item.book_id})">
                                <img src="${item.cover_url}" 
                                     alt="${item.title}"
                                     class="w-full h-full object-cover">
                            </div>
                            <div class="p-4">
                                <h3 class="font-bold text-lg text-gray-900 truncate">${item.title}</h3>
                                <p class="text-gray-600 text-sm mt-1">by ${item.author}</p>
                                <div class="flex justify-between items-center mt-4">
                                    <span class="text-xl font-bold text-indigo-600">${formatPrice(item.price)}</span>
                                    <span class="text-xs px-2 py-1 bg-gray-100 text-gray-600 rounded">${item.book_condition}</span>
                                </div>
                                <div class="mt-4 flex space-x-2">
                                    <button onclick="event.stopPropagation(); addToCart(${item.book_id})" 
                                            class="flex-1 bg-indigo-600 text-white py-2 rounded-lg text-sm font-medium hover:bg-indigo-700">
                                        Add to Cart
                                    </button>
                                    <button onclick="event.stopPropagation(); toggleWishlist(${item.book_id})" 
                                            class="px-3 border border-red-500 text-red-500 rounded-lg hover:bg-red-50">
                                        <i class="fas fa-times"></i>
                                    </button>
                                </div>
                            </div>
                        </div>
                    `).join('')}
                </div>
            ` : `
                <div class="text-center py-20">
                    <i class="fas fa-heart text-4xl text-gray-300 mb-4"></i>
                    <h2 class="text-2xl font-bold text-gray-700">Your wishlist is empty</h2>
                    <p class="text-gray-600 mt-2">Save your favorite books here!</p>
                    <button onclick="renderPage('home')" 
                            class="mt-4 bg-indigo-600 text-white px-6 py-3 rounded-lg font-medium hover:bg-indigo-700">
                        Browse Books
                    </button>
                </div>
            `}
        </div>
    `);
}

function renderDonatePage() {
    $('#main-content').html(`
        <div class="max-w-6xl mx-auto">
            <h1 class="text-3xl font-bold text-gray-900 mb-2 text-center">Support Literacy</h1>
            <p class="text-gray-600 text-center mb-8">Your donation helps make books accessible to everyone</p>
            
            <div class="grid md:grid-cols-2 gap-8">
                <!-- Financial Donation -->
                <div class="bg-white rounded-xl shadow-lg p-6">
                    <div class="text-center mb-6">
                        <i class="fas fa-donate text-4xl text-green-500 mb-4"></i>
                        <h3 class="text-xl font-bold text-gray-900">Financial Donation</h3>
                        <p class="text-gray-600 mt-2">Support our mission with a monetary contribution</p>
                    </div>
                    
                    <form id="money-donation-form">
                        <div class="mb-6">
                            <label class="block text-sm font-medium text-gray-700 mb-3">Select Amount</label>
                            <div class="grid grid-cols-3 gap-3">
                                ${[10, 25, 50, 100, 250, 'Other'].map(amount => `
                                    <button type="button" 
                                            class="amount-btn p-4 border-2 rounded-lg font-bold hover:border-indigo-600 hover:text-indigo-600 transition ${amount === 25 ? 'border-indigo-600 text-indigo-600' : 'border-gray-200 text-gray-700'}"
                                            data-amount="${amount}">
                                        ${amount === 'Other' ? 'Other' : `$${amount}`}
                                    </button>
                                `).join('')}
                            </div>
                        </div>
                        
                        <div class="mb-6 hidden" id="custom-amount">
                            <label class="block text-sm font-medium text-gray-700 mb-1">Custom Amount</label>
                            <div class="flex">
                                <span class="bg-gray-100 border border-r-0 rounded-l-lg px-4 py-2">$</span>
                                <input type="number" id="custom-amount-input" 
                                       class="flex-1 border rounded-r-lg px-4 py-2 focus:ring-2 focus:ring-indigo-500"
                                       placeholder="Enter amount" min="1" step="0.01">
                            </div>
                        </div>
                        
                        <div class="mb-6">
                            <label class="block text-sm font-medium text-gray-700 mb-1">Payment Method</label>
                            <select id="payment-method" class="w-full border rounded-lg px-4 py-2 focus:ring-2 focus:ring-indigo-500">
                                <option>Credit/Debit Card</option>
                                <option>PayPal</option>
                                <option>Bank Transfer</option>
                            </select>
                        </div>
                        
                        <button type="submit" 
                                class="w-full bg-green-600 text-white py-3 rounded-lg font-bold hover:bg-green-700 transition">
                            Donate Now
                        </button>
                    </form>
                </div>
                
                <!-- Book Donation -->
                <div class="bg-white rounded-xl shadow-lg p-6">
                    <div class="text-center mb-6">
                        <i class="fas fa-book text-4xl text-blue-500 mb-4"></i>
                        <h3 class="text-xl font-bold text-gray-900">Donate Books</h3>
                        <p class="text-gray-600 mt-2">Share your gently used books with others</p>
                    </div>
                    
                    <form id="book-donation-form">
                        <div class="space-y-4">
                            <div class="grid md:grid-cols-2 gap-4">
                                <div>
                                    <label class="block text-sm font-medium text-gray-700 mb-1">Book Title *</label>
                                    <input type="text" id="book-title" required 
                                           class="w-full border rounded-lg px-4 py-2 focus:ring-2 focus:ring-indigo-500">
                                </div>
                                <div>
                                    <label class="block text-sm font-medium text-gray-700 mb-1">Author *</label>
                                    <input type="text" id="book-author" required 
                                           class="w-full border rounded-lg px-4 py-2 focus:ring-2 focus:ring-indigo-500">
                                </div>
                            </div>
                            
                            <div>
                                <label class="block text-sm font-medium text-gray-700 mb-1">Condition *</label>
                                <select id="book-condition" class="w-full border rounded-lg px-4 py-2 focus:ring-2 focus:ring-indigo-500">
                                    <option>New</option>
                                    <option>Like New</option>
                                    <option>Good</option>
                                    <option>Fair</option>
                                </select>
                            </div>
                            
                            <div>
                                <label class="block text-sm font-medium text-gray-700 mb-1">Pickup Address *</label>
                                <textarea id="pickup-address" required rows="3"
                                          class="w-full border rounded-lg px-4 py-2 focus:ring-2 focus:ring-indigo-500"
                                          placeholder="Enter your address for book pickup"></textarea>
                            </div>
                            
                            <div>
                                <label class="block text-sm font-medium text-gray-700 mb-1">Notes (Optional)</label>
                                <textarea id="donation-notes" rows="2"
                                          class="w-full border rounded-lg px-4 py-2 focus:ring-2 focus:ring-indigo-500"
                                          placeholder="Any additional information about the book"></textarea>
                            </div>
                        </div>
                        
                        <button type="submit" 
                                class="w-full mt-6 bg-blue-600 text-white py-3 rounded-lg font-bold hover:bg-blue-700 transition">
                            Schedule Book Pickup
                        </button>
                    </form>
                </div>
            </div>
        </div>
    `);
    
    $('.amount-btn').on('click', function() {
        $('.amount-btn').removeClass('border-indigo-600 text-indigo-600').addClass('border-gray-200 text-gray-700');
        $(this).removeClass('border-gray-200 text-gray-700').addClass('border-indigo-600 text-indigo-600');
        
        if ($(this).data('amount') === 'Other') {
            $('#custom-amount').removeClass('hidden');
        } else {
            $('#custom-amount').addClass('hidden');
        }
    });
    
    $('#money-donation-form').on('submit', async function(e) {
        e.preventDefault();
        
        const amount = $('.amount-btn.border-indigo-600').data('amount');
        const customAmount = $('#custom-amount-input').val();
        const paymentMethod = $('#payment-method').val();
        
        if (amount === 'Other' && (!customAmount || customAmount <= 0)) {
            showToast('Please enter a valid amount', 'error');
            return;
        }
        
        const donationAmount = amount === 'Other' ? customAmount : amount;
        
        const donationData = {
            donation_type: 'financial',
            amount: parseFloat(donationAmount),
            payment_method: paymentMethod
        };
        
        const donationId = await createDonation(donationData);
        if (donationId) {
            setTimeout(() => renderPage('home'), 2000);
        }
    });
    
    $('#book-donation-form').on('submit', async function(e) {
        e.preventDefault();
        
        const donationData = {
            donation_type: 'book',
            book_title: $('#book-title').val(),
            book_author: $('#book-author').val(),
            book_condition: $('#book-condition').val(),
            pickup_address: $('#pickup-address').val(),
            notes: $('#donation-notes').val()
        };
        
        const donationId = await createDonation(donationData);
        if (donationId) {
            setTimeout(() => renderPage('home'), 2000);
        }
    });
}

async function renderVolunteerPage() {
    const pendingOrders = await getAvailableOrders();
    const myAssignments = await getVolunteerAssignments();
    const activeAssignments = myAssignments.filter(a => a.status !== 'delivered');
    
    $('#main-content').html(`
        <div class="max-w-6xl mx-auto">
            <div class="mb-8">
                <h1 class="text-3xl font-bold text-gray-900">Volunteer Dashboard</h1>
                <p class="text-gray-600 mt-2">Welcome, ${currentUser.name}! Thank you for helping deliver books.</p>
            </div>
            
            <!-- Stats -->
            <div class="grid grid-cols-1 md:grid-cols-3 gap-6 mb-8">
                <div class="bg-white rounded-xl shadow-lg p-6">
                    <div class="flex items-center">
                        <div class="bg-blue-100 p-3 rounded-lg mr-4">
                            <i class="fas fa-tasks text-blue-600 text-xl"></i>
                        </div>
                        <div>
                            <p class="text-sm text-gray-600">Available Deliveries</p>
                            <p class="text-2xl font-bold text-gray-900">${pendingOrders.length}</p>
                        </div>
                    </div>
                </div>
                
                <div class="bg-white rounded-xl shadow-lg p-6">
                    <div class="flex items-center">
                        <div class="bg-green-100 p-3 rounded-lg mr-4">
                            <i class="fas fa-check-circle text-green-600 text-xl"></i>
                        </div>
                        <div>
                            <p class="text-sm text-gray-600">Completed</p>
                            <p class="text-2xl font-bold text-gray-900">${myAssignments.filter(a => a.status === 'delivered').length}</p>
                        </div>
                    </div>
                </div>
                
                <div class="bg-white rounded-xl shadow-lg p-6">
                    <div class="flex items-center">
                        <div class="bg-purple-100 p-3 rounded-lg mr-4">
                            <i class="fas fa-star text-purple-600 text-xl"></i>
                        </div>
                        <div>
                            <p class="text-sm text-gray-600">Rating</p>
                            <p class="text-2xl font-bold text-gray-900">4.8/5</p>
                        </div>
                    </div>
                </div>
            </div>
            
            <!-- Available Deliveries -->
            <div class="grid md:grid-cols-2 gap-8">
                <div class="bg-white rounded-xl shadow-lg p-6">
                    <h3 class="text-xl font-bold text-gray-900 mb-4">Available Deliveries</h3>
                    
                    ${pendingOrders.length > 0 ? pendingOrders.map(order => `
                        <div class="border rounded-lg p-4 mb-4 bg-gray-50">
                            <div class="flex justify-between items-start mb-3">
                                <div>
                                    <h4 class="font-bold text-gray-900">Order #${order.id}</h4>
                                    <p class="text-sm text-gray-600">${order.item_count || 0} book(s)</p>
                                </div>
                                <span class="px-2 py-1 bg-yellow-100 text-yellow-800 text-xs font-bold rounded">Pending</span>
                            </div>
                            <p class="text-sm text-gray-600 mb-2">
                                <i class="fas fa-user mr-1"></i> ${order.user_name}
                            </p>
                            <p class="text-sm text-gray-600 mb-4">
                                <i class="fas fa-map-marker-alt mr-1"></i> ${order.shipping_address}
                            </p>
                            <button onclick="acceptDelivery(${order.id})" 
                                    class="w-full bg-green-600 text-white py-2 rounded-lg font-medium hover:bg-green-700 transition">
                                Accept Delivery
                            </button>
                        </div>
                    `).join('') : `
                        <div class="text-center py-8">
                            <i class="fas fa-check-circle text-4xl text-gray-300 mb-4"></i>
                            <p class="text-gray-500">No available deliveries at the moment</p>
                        </div>
                    `}
                </div>
                
                <!-- My Assignments -->
                <div class="bg-white rounded-xl shadow-lg p-6">
                    <h3 class="text-xl font-bold text-gray-900 mb-4">My Active Assignments</h3>
                    
                    ${activeAssignments.length > 0 ? 
                        activeAssignments.map(assignment => `
                        <div class="border rounded-lg p-4 mb-4">
                            <div class="flex justify-between items-start mb-3">
                                <div>
                                    <h4 class="font-bold text-gray-900">Order #${assignment.order_id}</h4>
                                    <p class="text-sm text-gray-600">${assignment.items ? assignment.items.length : 0} book(s)</p>
                                </div>
                                <span class="px-2 py-1 ${assignment.status === 'assigned' ? 'bg-blue-100 text-blue-800' : 'bg-green-100 text-green-800'} text-xs font-bold rounded">${assignment.status}</span>
                            </div>
                            <p class="text-sm text-gray-600 mb-4">
                                <i class="fas fa-map-marker-alt mr-1"></i> ${assignment.shipping_address}
                            </p>
                            <div class="flex space-x-2">
                                ${assignment.status === 'assigned' ? `
                                <button onclick="updateDeliveryStatus(${assignment.id}, 'picked_up')" 
                                        class="flex-1 bg-blue-600 text-white py-2 rounded-lg text-sm font-medium hover:bg-blue-700">
                                    Mark as Picked Up
                                </button>
                                ` : ''}
                                <button onclick="updateDeliveryStatus(${assignment.id}, 'delivered')" 
                                        class="flex-1 bg-green-600 text-white py-2 rounded-lg text-sm font-medium hover:bg-green-700">
                                    Mark as Delivered
                                </button>
                            </div>
                        </div>
                    `).join('') : `
                        <div class="text-center py-8">
                            <i class="fas fa-inbox text-4xl text-gray-300 mb-4"></i>
                            <p class="text-gray-500">No active assignments</p>
                            <p class="text-sm text-gray-400 mt-1">Accept a delivery to get started</p>
                        </div>
                    `}
                    
                    <!-- Delivery Instructions -->
                    ${activeAssignments.length > 0 ? `
                    <div class="mt-8 pt-6 border-t">
                        <h4 class="font-bold text-gray-900 mb-3">Delivery Instructions</h4>
                        <ul class="text-sm text-gray-600 space-y-2">
                            <li class="flex items-center">
                                <i class="fas fa-check-circle text-green-500 mr-2"></i>
                                Contact customer before delivery
                            </li>
                            <li class="flex items-center">
                                <i class="fas fa-check-circle text-green-500 mr-2"></i>
                                Handle books with care
                            </li>
                            <li class="flex items-center">
                                <i class="fas fa-check-circle text-green-500 mr-2"></i>
                                Get customer signature upon delivery
                            </li>
                        </ul>
                    </div>
                    ` : ''}
                </div>
            </div>
        </div>
    `);
}

async function renderAdminPage() {
    await getPendingDonations();
    await getAllUsers();
    const stats = await getAdminStats();
    const recentOrders = allOrders.slice(-5).reverse();
    
    $('#main-content').html(`
        <div class="max-w-7xl mx-auto">
            <div class="mb-8">
                <h1 class="text-3xl font-bold text-gray-900">Admin Dashboard</h1>
                <p class="text-gray-600 mt-2">Welcome, ${currentUser.name}</p>
            </div>
            
            <!-- Stats -->
            <div class="grid grid-cols-2 md:grid-cols-4 gap-4 mb-8">
                <div class="bg-white rounded-xl shadow-lg p-6 text-center">
                    <p class="text-3xl font-bold text-indigo-600">${stats ? stats.users : '0'}</p>
                    <p class="text-sm text-gray-600 mt-1">Users</p>
                </div>
                <div class="bg-white rounded-xl shadow-lg p-6 text-center">
                    <p class="text-3xl font-bold text-green-600">${stats ? stats.books : '0'}</p>
                    <p class="text-sm text-gray-600 mt-1">Books</p>
                </div>
                <div class="bg-white rounded-xl shadow-lg p-6 text-center">
                    <p class="text-3xl font-bold text-yellow-600">${allPendingDonations.length}</p>
                    <p class="text-sm text-gray-600 mt-1">Pending</p>
                </div>
                <div class="bg-white rounded-xl shadow-lg p-6 text-center">
                    <p class="text-3xl font-bold text-purple-600">${stats ? stats.orders : '0'}</p>
                    <p class="text-sm text-gray-600 mt-1">Orders</p>
                </div>
            </div>
            
            <!-- Main Content -->
            <div class="grid lg:grid-cols-3 gap-8">
                <!-- Pending Donations -->
                <div class="lg:col-span-2">
                    <div class="bg-white rounded-xl shadow-lg p-6">
                        <div class="flex justify-between items-center mb-6">
                            <h3 class="text-xl font-bold text-gray-900">Pending Book Donations</h3>
                            <span class="px-3 py-1 bg-yellow-100 text-yellow-800 text-sm font-bold rounded-full">${allPendingDonations.length} pending</span>
                        </div>
                        
                        ${allPendingDonations.length > 0 ? allPendingDonations.map(donation => `
                            <div class="border rounded-lg p-4 mb-4">
                                <div class="flex justify-between items-start mb-3">
                                    <div>
                                        <h4 class="font-bold text-gray-900">${donation.book_title}</h4>
                                        <p class="text-sm text-gray-600">by ${donation.book_author}</p>
                                        <p class="text-xs text-gray-500 mt-1">
                                            <i class="fas fa-user mr-1"></i> Donated by ${donation.user_name}
                                        </p>
                                    </div>
                                    <span class="px-2 py-1 bg-gray-100 text-gray-800 text-xs rounded">${donation.book_condition}</span>
                                </div>
                                <div class="flex space-x-2">
                                    <button onclick="approveDonation(${donation.id})" 
                                            class="flex-1 bg-green-600 text-white py-2 rounded-lg text-sm font-medium hover:bg-green-700">
                                        <i class="fas fa-check mr-1"></i> Approve
                                    </button>
                                    <button onclick="rejectDonation(${donation.id})" 
                                            class="flex-1 bg-red-600 text-white py-2 rounded-lg text-sm font-medium hover:bg-red-700">
                                        <i class="fas fa-times mr-1"></i> Reject
                                    </button>
                                </div>
                            </div>
                        `).join('') : `
                            <div class="text-center py-8">
                                <i class="fas fa-check-circle text-4xl text-gray-300 mb-4"></i>
                                <p class="text-gray-500">No pending donations</p>
                            </div>
                        `}
                    </div>
                </div>
                
                <!-- Quick Actions & Users -->
                <div class="space-y-8">
                    <!-- Quick Actions -->
                    <div class="bg-white rounded-xl shadow-lg p-6">
                        <h3 class="text-xl font-bold text-gray-900 mb-4">Quick Actions</h3>
                        <div class="space-y-3">
                            <button onclick="addNewBook()" 
                                    class="w-full bg-indigo-600 text-white py-3 rounded-lg font-medium hover:bg-indigo-700 transition flex items-center justify-center">
                                <i class="fas fa-plus mr-2"></i> Add New Book
                            </button>
                            <button onclick="viewAllOrders()" 
                                    class="w-full border border-indigo-600 text-indigo-600 py-3 rounded-lg font-medium hover:bg-indigo-50 transition flex items-center justify-center">
                                <i class="fas fa-shopping-cart mr-2"></i> View All Orders
                            </button>
                            <button onclick="viewAllUsers()" 
                                    class="w-full border border-indigo-600 text-indigo-600 py-3 rounded-lg font-medium hover:bg-indigo-50 transition flex items-center justify-center">
                                <i class="fas fa-users mr-2"></i> View All Users
                            </button>
                        </div>
                    </div>
                    
                    <!-- User Management -->
                    <div class="bg-white rounded-xl shadow-lg p-6">
                        <h3 class="text-xl font-bold text-gray-900 mb-4">User Management</h3>
                        <div class="space-y-4">
                            ${allUsers.slice(0, 3).map(user => `
                                <div class="flex items-center justify-between">
                                    <div>
                                        <p class="font-medium text-gray-900">${user.name}</p>
                                        <p class="text-sm text-gray-600">${user.email}</p>
                                    </div>
                                    <div class="flex items-center space-x-2">
                                        <span class="px-2 py-1 bg-gray-100 text-gray-800 text-xs font-bold rounded">${user.role}</span>
                                        <button onclick="editUser(${user.id})" class="text-indigo-600 hover:text-indigo-800">
                                            <i class="fas fa-edit"></i>
                                        </button>
                                    </div>
                                </div>
                            `).join('')}
                            
                            ${allUsers.length > 3 ? `
                                <div class="text-center pt-4 border-t">
                                    <button onclick="viewAllUsers()" class="text-indigo-600 hover:text-indigo-800 font-medium">
                                        View All ${allUsers.length} Users
                                    </button>
                                </div>
                            ` : ''}
                        </div>
                    </div>
                </div>
            </div>
            
            <!-- Recent Orders -->
            <div class="mt-8 bg-white rounded-xl shadow-lg p-6">
                <h3 class="text-xl font-bold text-gray-900 mb-6">Recent Orders</h3>
                <div class="overflow-x-auto">
                    <table class="w-full">
                        <thead>
                            <tr class="border-b">
                                <th class="text-left py-3 text-sm font-medium text-gray-700">Order ID</th>
                                <th class="text-left py-3 text-sm font-medium text-gray-700">Customer</th>
                                <th class="text-left py-3 text-sm font-medium text-gray-700">Total</th>
                                <th class="text-left py-3 text-sm font-medium text-gray-700">Status</th>
                                <th class="text-left py-3 text-sm font-medium text-gray-700">Date</th>
                            </tr>
                        </thead>
                        <tbody>
                            ${recentOrders.map(order => `
                                <tr class="border-b hover:bg-gray-50">
                                    <td class="py-3 text-sm">#${order.id}</td>
                                    <td class="py-3 text-sm">${order.user_name}</td>
                                    <td class="py-3 text-sm font-bold">${formatPrice(order.total_amount)}</td>
                                    <td class="py-3">
                                        <span class="px-2 py-1 ${order.status === 'delivered' ? 'bg-green-100 text-green-800' : 'bg-yellow-100 text-yellow-800'} text-xs font-bold rounded">
                                            ${order.status}
                                        </span>
                                    </td>
                                    <td class="py-3 text-sm text-gray-600">${new Date(order.created_at).toLocaleDateString()}</td>
                                </tr>
                            `).join('')}
                        </tbody>
                    </table>
                </div>
            </div>
        </div>
    `);
}

function renderAboutPage() {
    $('#main-content').html(`
        <div class="max-w-4xl mx-auto">
            <div class="text-center mb-12">
                <h1 class="text-4xl font-bold text-gray-900 mb-4">About ThinBook</h1>
                <p class="text-xl text-gray-600">Making books accessible to everyone, one page at a time</p>
            </div>
            
            <div class="bg-white rounded-xl shadow-lg p-8 mb-8">
                <h2 class="text-2xl font-bold text-gray-900 mb-6">Our Mission</h2>
                <p class="text-gray-700 leading-relaxed mb-4">
                    ThinBook is a non-profit organization dedicated to promoting literacy by making books affordable 
                    and accessible to readers from all walks of life.
                </p>
                <p class="text-gray-700 leading-relaxed">
                    We provide second-hand books at affordable prices, supported by generous donations from our community. 
                    Our volunteer-driven delivery system ensures that books reach readers who need them most.
                </p>
            </div>
        </div>
    `);
}

function renderContactPage() {
    $('#main-content').html(`
        <div class="max-w-4xl mx-auto">
            <div class="text-center mb-12">
                <h1 class="text-4xl font-bold text-gray-900 mb-4">Contact Us</h1>
                <p class="text-xl text-gray-600">We'd love to hear from you</p>
            </div>
            
            <div class="bg-white rounded-xl shadow-lg p-8">
                <h2 class="text-2xl font-bold text-gray-900 mb-6">Send a Message</h2>
                
                <form id="contact-form">
                    <div class="space-y-4">
                        <div>
                            <label class="block text-sm font-medium text-gray-700 mb-1">Name *</label>
                            <input type="text" required 
                                   class="w-full border rounded-lg px-4 py-2 focus:ring-2 focus:ring-indigo-500 focus:border-indigo-500">
                        </div>
                        
                        <div>
                            <label class="block text-sm font-medium text-gray-700 mb-1">Email *</label>
                            <input type="email" required 
                                   class="w-full border rounded-lg px-4 py-2 focus:ring-2 focus:ring-indigo-500 focus:border-indigo-500">
                        </div>
                        
                        <div>
                            <label class="block text-sm font-medium text-gray-700 mb-1">Message *</label>
                            <textarea required rows="4"
                                      class="w-full border rounded-lg px-4 py-2 focus:ring-2 focus:ring-indigo-500 focus:border-indigo-500"></textarea>
                        </div>
                    </div>
                    
                    <button type="submit" 
                            class="w-full mt-6 bg-indigo-600 text-white py-3 rounded-lg font-bold hover:bg-indigo-700 transition">
                        Send Message
                    </button>
                </form>
            </div>
        </div>
    `);
    
    $('#contact-form').on('submit', function(e) {
        e.preventDefault();
        showToast('Message sent successfully! We will get back to you soon.', 'success');
        $(this).trigger('reset');
    });
}


async function addNewBook() {
    const bookTitle = prompt('Enter book title:');
    if (!bookTitle) return;
    
    const bookAuthor = prompt('Enter author name:');
    if (!bookAuthor) return;
    
    const bookPrice = parseFloat(prompt('Enter price:'));
    if (isNaN(bookPrice)) return;
    
    const bookCondition = prompt('Enter condition (New/Like New/Good/Fair/Poor):', 'Good');
    const description = prompt('Enter description:', 'New book added by admin');
    
    const bookData = {
        title: bookTitle,
        author: bookAuthor,
        price: bookPrice,
        condition: bookCondition,
        description: description,
        cover_url: 'https://via.placeholder.com/300x400?text=New+Book',
        video_id: ''
    };
    
    await addNewBook(bookData);
    await renderAdminPage();
}

function viewAllOrders() {
    showToast('Viewing all orders', 'info');
}

async function viewAllUsers() {
    await getAllUsers();
    
    const usersHtml = `
        <div class="max-w-4xl mx-auto">
            <div class="flex justify-between items-center mb-6">
                <h2 class="text-2xl font-bold text-gray-900">All Users (${allUsers.length})</h2>
                <button onclick="renderPage('admin')" class="text-indigo-600 hover:text-indigo-800">
                    <i class="fas fa-arrow-left mr-2"></i>Back to Admin
                </button>
            </div>
            <div class="bg-white rounded-xl shadow-lg p-6">
                <div class="overflow-x-auto">
                    <table class="w-full">
                        <thead>
                            <tr class="border-b">
                                <th class="text-left py-3 text-sm font-medium text-gray-700">ID</th>
                                <th class="text-left py-3 text-sm font-medium text-gray-700">Name</th>
                                <th class="text-left py-3 text-sm font-medium text-gray-700">Email</th>
                                <th class="text-left py-3 text-sm font-medium text-gray-700">Role</th>
                                <th class="text-left py-3 text-sm font-medium text-gray-700">Joined</th>
                                <th class="text-left py-3 text-sm font-medium text-gray-700">Actions</th>
                            </tr>
                        </thead>
                        <tbody>
                            ${allUsers.map(user => `
                                <tr class="border-b hover:bg-gray-50">
                                    <td class="py-3 text-sm">${user.id}</td>
                                    <td class="py-3 text-sm">${user.name}</td>
                                    <td class="py-3 text-sm">${user.email}</td>
                                    <td class="py-3">
                                        <span class="px-2 py-1 bg-gray-100 text-gray-800 text-xs font-bold rounded">
                                            ${user.role}
                                        </span>
                                    </td>
                                    <td class="py-3 text-sm text-gray-600">${new Date(user.created_at).toLocaleDateString()}</td>
                                    <td class="py-3">
                                        <button onclick="editUser(${user.id})" class="text-indigo-600 hover:text-indigo-800 mr-2">
                                            <i class="fas fa-edit"></i>
                                        </button>
                                    </td>
                                </tr>
                            `).join('')}
                        </tbody>
                    </table>
                </div>
            </div>
        </div>
    `;
    
    $('#main-content').html(usersHtml);
}

function demoLogin(email, password) {
    $('#login-email').val(email);
    $('#login-password').val(password);
    $('#login-form').submit();
}


$(document).ready(function() {
    init();
});