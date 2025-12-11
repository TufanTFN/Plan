// =========================================================
// 🚨 CRITICAL: FIREBASE CONFIGURATION
// =========================================================
// !!! WARNING: Replace the placeholders below with your actual Firebase config.

const firebaseConfig = {
    apiKey: "AAAAQcRP5m0:APA91bHqfcFmOj2H3sRN0m4xin9osPXsd8FaYrMRB9jHXyDNRX7a8KEz0KrQhgw3qEs-pLHTMLpCBJy1ofk6rpcT1G9mGjeN5KWGEyENLYjzL2GdaID5HW7AQi96sum1xO6K7-sy-X9H",
    authDomain: "jalaloaded-14862.firebaseapp.com",
    databaseURL: "https://jalaloaded-14862-default-rtdb.firebaseio.com",
    projectId: "jalaloaded-14862",
    storageBucket: "jalaloaded-14862.appspot.com",
    messagingSenderId: "282466444909",
    appId: "1:282466444909:android:ed6f92384d09425f"
};

// Initialize Firebase
const app = firebase.initializeApp(firebaseConfig);
const auth = app.auth();
const database = app.database();
const employeesRef = database.ref('employees'); // Root path for employee data

// =========================================================
// --- Global Variables and DOM Selectors ---
const form = document.getElementById('employee-form');
const employeeList = document.getElementById('employee-list');
const submitBtn = document.getElementById('submit-btn');
const searchInput = document.getElementById('search-input');
const exportBtn = document.getElementById('export-csv-btn');
const unitFilter = document.getElementById('unit-filter'); 
const themeSelector = document.getElementById('theme-selector'); 

// --- Login/Setup Selectors ---
const setupContainer = document.getElementById('setup-container'); 
const setupForm = document.getElementById('setup-form');
const setupEmailInput = document.getElementById('setup-email');
const setupPasswordInput = document.getElementById('setup-password');
const loginContainer = document.getElementById('login-container');
const appContainer = document.getElementById('app-container');
const loginForm = document.getElementById('login-form');
const loginEmailInput = document.getElementById('email');
const loginPasswordInput = document.getElementById('password');
const loginMessage = document.getElementById('login-message');
const setupMessage = document.getElementById('setup-message');     
const logoutBtn = document.getElementById('logout-btn');

// --- LOCAL STORAGE KEY (Theme still uses Local Storage) ---
const THEME_KEY = 'userTheme'; 

let employees = []; // Data will be populated from Firebase
let currentFilteredData = []; 

// =========================================================
// A. FIREBASE ADMIN SETUP & LOGIN (Cross-Device Auth)
// =========================================================

function checkAuthState() {
    auth.onAuthStateChanged(user => {
        if (user) {
            // User is signed in (logged in on ANY device)
            setupContainer.classList.add('hidden');
            loginContainer.classList.add('hidden');
            appContainer.classList.remove('hidden');
            
            // Start listening for data updates
            listenForEmployeeData(); 
            
        } else {
            // User is signed out or no user is signed in

            // Check if there are ANY users registered in Firebase Auth
            // This requires a Cloud Function or checking the Realtime DB, but for a 
            // simple client-side check, we'll try to retrieve the user list.
            // Since client-side JS cannot check the full user list securely, 
            // we will use a simple flag in the Realtime Database called 'admin_setup_complete'
            database.ref('admin_setup_complete').once('value').then(snapshot => {
                if (snapshot.val() === true) {
                    // Setup is complete, show login screen
                    setupContainer.classList.add('hidden');
                    loginContainer.classList.remove('hidden');
                } else {
                    // Setup is NOT complete, show setup screen
                    setupContainer.classList.remove('hidden');
                    loginContainer.classList.add('hidden');
                }
            }).catch(error => {
                console.error("Error checking setup status:", error);
                setupContainer.classList.remove('hidden');
            });

            appContainer.classList.add('hidden');
        }
    });
}

// 1. Handle Initial Admin Setup (Create user in Firebase Auth)
setupForm.addEventListener('submit', async function(e) {
    e.preventDefault();
    
    const email = setupEmailInput.value.trim();
    const password = setupPasswordInput.value.trim();

    setupMessage.textContent = 'Creating account...';
    setupMessage.style.color = 'blue';

    try {
        await auth.createUserWithEmailAndPassword(email, password);
        
        // Mark setup as complete in the database
        await database.ref('admin_setup_complete').set(true);

        setupMessage.textContent = 'Account created successfully! Logging you in...';
        setupMessage.style.color = 'green';
        
    } catch (error) {
        setupMessage.textContent = `Error: ${error.message}`;
        setupMessage.style.color = 'red';
    }
});

// 2. Handle Admin Login
loginForm.addEventListener('submit', async function(e) {
    e.preventDefault();
    
    const email = loginEmailInput.value.trim();
    const password = loginPasswordInput.value.trim();

    loginMessage.textContent = 'Logging in...';
    loginMessage.style.color = 'blue';

    try {
        await auth.signInWithEmailAndPassword(email, password);
        loginMessage.textContent = '';
        // checkAuthState handles showing the app
        
    } catch (error) {
        loginMessage.textContent = `Error: ${error.message}`;
        loginMessage.style.color = 'red';
        loginPasswordInput.value = '';
    }
});

// 3. Handle Logout
logoutBtn.addEventListener('click', function() {
    auth.signOut();
    employees = []; // Clear local array on logout
    renderEmployees([]); // Clear table
});


// =========================================================
// B. FIREBASE DATA OPERATIONS (CRUD)
// =========================================================

function listenForEmployeeData() {
    employeesRef.on('value', snapshot => {
        const data = snapshot.val();
        // Convert Firebase object data into an array of employees
        employees = data ? Object.keys(data).map(key => ({
            ...data[key],
            id: key // Use the Firebase key as the employee ID
        })) : [];
        
        applyFilters(); // Re-render table when data changes
    }, error => {
        console.error("Firebase data error:", error);
        alert("Error loading employee data. Check Firebase rules.");
    });
}

// 1. Add/Edit Employee (Save)
form.addEventListener('submit', async function(e) {
    e.preventDefault();
    
    submitBtn.disabled = true;
    submitBtn.textContent = 'Saving...';

    const id = document.getElementById('employee-id').value;
    const staffId = document.getElementById('staff-id').value.trim();
    const name = document.getElementById('name').value.trim();
    const unit = document.getElementById('unit').value; 
    const position = document.getElementById('position').value.trim();
    const joinDate = document.getElementById('join-date').value; 
    const phone = document.getElementById('phone').value.trim(); 
    const email = document.getElementById('employee-email').value.trim(); // Changed ID to avoid conflict with login email
    
    // Check for duplicate Staff ID, excluding the current employee being edited
    const isDuplicate = employees.some(emp => 
        emp.staffId === staffId && emp.id !== id
    );

    if (isDuplicate) {
        alert('Error: This Staff ID already exists. Please use a unique ID.');
        submitBtn.disabled = false;
        submitBtn.textContent = id ? 'Save Changes' : 'Add Employee';
        return;
    }

    const employeeData = { 
        staffId, 
        name, 
        unit, 
        position, 
        joinDate, 
        phone, 
        email 
    };

    try {
        if (id) {
            // Update existing record using the Firebase key (id)
            await database.ref('employees/' + id).update(employeeData);
        } else {
            // Push new record, Firebase automatically generates the key (id)
            await employeesRef.push(employeeData);
        }

        form.reset(); 
        document.getElementById('employee-id').value = ''; 
        submitBtn.textContent = 'Add Employee'; // Reset button text

    } catch (error) {
        alert(`Failed to save data: ${error.message}`);
        console.error("Firebase save error:", error);
    }
    
    submitBtn.disabled = false;
});

// 2. Edit Employee (Load Data to Form)
function editEmployee(id) {
    const employee = employees.find(emp => emp.id === id);
    if (employee) {
        document.getElementById('employee-id').value = employee.id;
        document.getElementById('staff-id').value = employee.staffId;
        document.getElementById('name').value = employee.name;
        document.getElementById('unit').value = employee.unit;       
        document.getElementById('position').value = employee.position;
        
        document.getElementById('join-date').value = employee.joinDate; 
        document.getElementById('phone').value = employee.phone;       
        document.getElementById('employee-email').value = employee.email;       
        
        submitBtn.textContent = 'Save Changes'; 
        window.scrollTo(0, 0); 
    }
}

// 3. Delete Employee
function deleteEmployee(id) {
    if (confirm('Are you sure you want to delete this employee?')) {
        try {
            // Remove the record using the Firebase key (id)
            database.ref('employees/' + id).remove();
        } catch (error) {
            alert(`Failed to delete data: ${error.message}`);
            console.error("Firebase delete error:", error);
        }
    }
}


// =========================================================
// C. SEARCH, FILTER & RENDER
// =========================================================

function renderEmployees(filteredData) {
    employeeList.innerHTML = ''; 
    currentFilteredData = filteredData; 

    if (filteredData.length === 0) {
        const row = employeeList.insertRow();
        const cell = row.insertCell();
        cell.colSpan = 8;
        cell.textContent = "No employees found matching the current filter criteria.";
        cell.style.textAlign = 'center';
        return;
    }

    filteredData.forEach(emp => {
        const row = employeeList.insertRow();
        row.insertCell().textContent = emp.staffId; 
        row.insertCell().textContent = emp.name;
        row.insertCell().textContent = emp.unit;        
        row.insertCell().textContent = emp.position;
        
        row.insertCell().textContent = emp.joinDate; 
        row.insertCell().textContent = emp.phone;    
        row.insertCell().textContent = emp.email;    
        
        const actionsCell = row.insertCell();

        const editButton = document.createElement('button');
        editButton.textContent = 'Edit';
        editButton.className = 'action-btn edit-btn';
        editButton.onclick = () => editEmployee(emp.id); 
        actionsCell.appendChild(editButton);

        const deleteButton = document.createElement('button');
        deleteButton.textContent = 'Delete';
        deleteButton.className = 'action-btn delete-btn';
        deleteButton.onclick = () => deleteEmployee(emp.id);
        actionsCell.appendChild(deleteButton);
    });
}

function applyFilters() {
    const searchTerm = searchInput.value.toLowerCase();
    const selectedUnit = unitFilter.value;
    
    let filteredEmployees = employees;

    // 1. Unit Filter
    if (selectedUnit !== 'All Units') {
        filteredEmployees = filteredEmployees.filter(emp => emp.unit === selectedUnit);
    }

    // 2. Text Search Filter
    if (searchTerm) {
        filteredEmployees = filteredEmployees.filter(emp => {
            const staffIdMatch = emp.staffId.toLowerCase().includes(searchTerm);
            const nameMatch = emp.name.toLowerCase().includes(searchTerm);
            const unitMatch = emp.unit.toLowerCase().includes(searchTerm);
            const positionMatch = emp.position.toLowerCase().includes(searchTerm);
            const phoneMatch = emp.phone.toLowerCase().includes(searchTerm); 
            const emailMatch = emp.email.toLowerCase().includes(searchTerm); 
            
            return staffIdMatch || nameMatch || unitMatch || positionMatch || phoneMatch || emailMatch;
        });
    }

    renderEmployees(filteredEmployees);
}

// Event listeners to trigger filtering
searchInput.addEventListener('keyup', applyFilters);
unitFilter.addEventListener('change', applyFilters);


// =========================================================
// D. EXPORT TO CSV
// =========================================================

function getCustomHeader(unit) {
    if (unit === 'Planning Unit') return 'FEDERAL MEDICAL CENTRE PLANING UNIT STAFF DATA';
    if (unit === 'Fire Service Unit') return 'FEDERAL MEDICAL CENTRE FIRE SERVICE UNIT STAFF DATA';
    if (unit === 'Estate Unit') return 'FEDERAL MEDICAL CENTRE ESTATE UNIT STAFF DATA';
    if (unit === 'Engineering Unit') return 'FEDERAL MEDICAL CENTRE ENGINEERING UNIT STAFF DATA';
    if (unit === 'Electrical Unit') return 'FEDERAL MEDICAL CENTRE ELECTRICAL UNIT STAFF DATA';
    
    return 'FEDERAL MEDICAL CENTRE ALL STAFF DATA';
}

function exportToCSV(data) {
    if (data.length === 0) {
        alert("The current view is empty. Nothing to export.");
        return;
    }
    
    const selectedUnit = unitFilter.value;
    const customTitle = `"${getCustomHeader(selectedUnit)}"\n\n`; 

    const headers = ['Staff ID', 'Name', 'Unit', 'Position', 'Date Joined', 'Phone', 'Email']; 
    const headerRow = headers.join(',') + '\n';

    const csvRows = data.map(employee => {
        const values = [
            `"'${employee.staffId}"`, 
            `"${employee.name.replace(/"/g, '""')}"`, 
            `"${employee.unit.replace(/"/g, '""')}"`, 
            `"${employee.position.replace(/"/g, '""')}"`, 
            `"${employee.joinDate}"`, 
            `"${employee.phone}"`,    
            `"${employee.email}"`    
        ];
        return values.join(',');
    }).join('\n');

    const csvContent = customTitle + headerRow + csvRows;

    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    
    const link = document.createElement('a');
    link.setAttribute('href', url);
    
    const unitName = selectedUnit.replace(/\s/g, '_');
    link.setAttribute('download', `employee_data_${unitName}.csv`);

    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    
    URL.revokeObjectURL(url); 
}

exportBtn.addEventListener('click', () => {
    exportToCSV(currentFilteredData);
});


// =========================================================
// E. THEME MANAGEMENT (Uses Local Storage)
// =========================================================

function applySavedTheme() {
    const savedTheme = localStorage.getItem(THEME_KEY) || 'light-theme';
    document.body.className = savedTheme;
    if (themeSelector) {
        themeSelector.value = savedTheme;
    }
}

// =========================================================
// F. INITIALIZATION
// =========================================================

document.addEventListener('DOMContentLoaded', () => {
    applySavedTheme(); 
    checkAuthState(); // Start listening for Firebase Auth state
});