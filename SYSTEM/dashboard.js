// Use localStorage to match your login.js and management.js
const role = localStorage.getItem('userRole');

if (!role) {
    alert("Please login first.");
    window.location.href = 'login.html';
} else if (role.toLowerCase() !== 'admin') {
    // This protects your Admin Dashboard from Cashier accounts
    alert("Access Denied: Admin privileges required.");
    window.location.href = 'cashier.html'; 
}

function handleLogout(event) {
    if (event) event.preventDefault();
    
    // Clear all stored session data
    localStorage.clear();
    
    // Immediately redirect to the login page
    window.location.href = 'login.html';
}