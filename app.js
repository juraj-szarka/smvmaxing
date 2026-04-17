// --- SUPABASE SETUP ---
const supabaseUrl = 'https://gdjvyfqljjhnaalqdyny.supabase.co'; // <-- Paste your URL here
const supabaseKey = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImdkanZ5ZnFsampobmFhbHFkeW55Iiwicm9sZSI6ImFub24iLCJpYXQiOjE3NzY0MTMyOTksImV4cCI6MjA5MTk4OTI5OX0.hMaNw-3dLGtO_kRWRI9cwxDHlVeDrh9pvkziUct3zpQ'; // <-- Paste your Anon Key here
const supabaseClient = window.supabase.createClient(supabaseUrl, supabaseKey);

// Global State
let profiles = [];
let currentUser = null; 
let currentLeft, currentRight;
let currentFilter = 'all';
let showAll = { male: false, female: false };
const K = 32;

let isLoginMode = false;

// --- AUTHENTICATION LOGIC ---

window.toggleAuthMode = function() {
    isLoginMode = !isLoginMode;
    document.getElementById('signup-fields').style.display = isLoginMode ? 'none' : 'block';
    document.getElementById('auth-title').innerText = isLoginMode ? 'Log In' : 'Sign Up';
    document.getElementById('auth-btn').innerText = isLoginMode ? 'Enter Arena' : 'Create Profile & Enter';
    document.querySelector('.toggle-auth').innerHTML = isLoginMode ? "Don't have an account? <b>Sign up here</b>" : "Already have an account? <b>Log in here</b>";
    document.getElementById('auth-message').innerText = '';
};

window.handleAuth = async function() {
    const email = document.getElementById('authEmail').value.trim();
    const password = document.getElementById('authPassword').value;
    const msg = document.getElementById('auth-message');

    if (!email || !password) return alert("Email and Password are required!");

    msg.innerText = "Processing...";
    msg.style.color = "blue";

    if (isLoginMode) {
        // MOCK LOGIN: Fetch profile by email & password
        const { data, error } = await supabaseClient.from('profiles2').select('*').eq('email', email).eq('password', password);
        
        if (error || !data || data.length === 0) {
            msg.innerText = "Invalid email or password.";
            msg.style.color = "red";
            return;
        }
        currentUser = data[0];
        completeLogin();

    } else {
        // SIGNUP
        const name = document.getElementById('regName').value.trim();
        const gender = document.getElementById('regGender').value;
        const img = document.getElementById('regImage').value.trim();
        const bio = document.getElementById('regBio').value.trim();
        const ig = document.getElementById('regIg').value.trim();

        if (!name || !img) return alert("Please fill in Name and Image URL!");

        // Check if email exists
        const { data: existingUser } = await supabaseClient.from('profiles2').select('id').eq('email', email);
        if (existingUser && existingUser.length > 0) {
            msg.innerText = "Email already in use. Please log in.";
            msg.style.color = "red";
            return;
        }

        const { data, error } = await supabaseClient.from('profiles2').insert([
            { name, gender, image: img, bio, email, password, instagram: ig }
        ]).select();

        if (error) {
            msg.innerText = "Error creating profile!";
            msg.style.color = "red";
            return;
        }
        currentUser = data[0];
        completeLogin();
    }
};

async function completeLogin() {
    document.getElementById('auth-section').style.display = 'none';
    document.getElementById('main-app').style.display = 'block';
    document.getElementById('orientation-overlay').style.display = 'flex';
    await fetchProfiles();
}

window.logout = function() {
    currentUser = null;
    document.getElementById('auth-section').style.display = 'flex';
    document.getElementById('main-app').style.display = 'none';
    
    // Clear inputs
    document.getElementById('authEmail').value = '';
    document.getElementById('authPassword').value = '';
}


// --- STARTUP & FETCHING ---

async function fetchProfiles() {
    const { data, error } = await supabaseClient.from('profiles2').select('*');
    if (error) {
        console.error("Error fetching from Supabase:", error);
        return;
    }
    profiles = data || [];
}

// --- NAVIGATION ---

window.showSection = function(sectionId) {
    document.querySelectorAll('.section').forEach(s => s.style.display = 'none');
    document.getElementById(sectionId).style.display = 'block';
    if (sectionId === 'arena') refreshArena();
    if (sectionId === 'leaderboard') renderLeaderboard();
};

window.changeCategory = function(val) {
    currentFilter = val;
    if (document.getElementById('arena').style.display !== 'none') refreshArena();
};

window.setInitialOrientation = function(val) {
    currentFilter = val;
    document.getElementById('genderFilter').value = val;
    document.getElementById('orientation-overlay').style.display = 'none';
    showSection('arena');
};


// --- ARENA & VOTING LOGIC ---

function getExpectedScore(rA, rB) {
    return 1 / (1 + Math.pow(10, (rB - rA) / 400));
}

window.handleVote = async function(side) {
    if (!currentLeft || !currentRight) return;

    let win = (side === 'left') ? currentLeft : currentRight;
    let lose = (side === 'left') ? currentRight : currentLeft;

    let expW = getExpectedScore(win.rating, lose.rating);
    let expL = getExpectedScore(lose.rating, win.rating);

    win.rating = Math.round(win.rating + K * (1 - expW));
    lose.rating = Math.round(lose.rating + K * (0 - expL));
    win.wins++;
    lose.losses++;

    loadNextPair();

    await supabaseClient.from('profiles2').update({ rating: win.rating, wins: win.wins }).eq('id', win.id);
    await supabaseClient.from('profiles2').update({ rating: lose.rating, losses: lose.losses }).eq('id', lose.id);
};

function refreshArena() {
    const arenaGrid = document.getElementById('vote-controls');
    const emptyState = document.getElementById('empty-state');

    // EXCLUDE CURRENT USER FROM VOTING
    let filteredProfiles = profiles.filter(p => p.id !== currentUser.id && (currentFilter === 'all' || p.gender === currentFilter));

    if (filteredProfiles.length < 2) {
        arenaGrid.style.display = 'none';
        emptyState.style.display = 'block';
    } else {
        arenaGrid.style.display = 'flex';
        emptyState.style.display = 'none';
        loadNextPair();
    }
}

function loadNextPair() {
    // EXCLUDE CURRENT USER FROM VOTING
    let filteredProfiles = profiles.filter(p => p.id !== currentUser.id && (currentFilter === 'all' || p.gender === currentFilter));
    
    if(filteredProfiles.length < 2) return;

    let i1 = Math.floor(Math.random() * filteredProfiles.length);
    let i2;
    do { i2 = Math.floor(Math.random() * filteredProfiles.length); } while (i1 === i2);

    currentLeft = filteredProfiles[i1];
    currentRight = filteredProfiles[i2];

    document.getElementById('name-left').innerText = currentLeft.name;
    document.getElementById('bio-left').innerText = currentLeft.bio;
    document.getElementById('img-left').src = currentLeft.image;
    
    document.getElementById('name-right').innerText = currentRight.name;
    document.getElementById('bio-right').innerText = currentRight.bio;
    document.getElementById('img-right').src = currentRight.image;
}

// --- LEADERBOARD & MODALS ---

function renderLeaderboard() {
    renderTable('male', 'ranking-list-male');
    renderTable('female', 'ranking-list-female');
}

function renderTable(gender, containerId) {
    const container = document.getElementById(containerId);
    if (!container) return; 
    container.innerHTML = "";
    
    let list = profiles.filter(p => p.gender === gender).sort((a, b) => b.rating - a.rating);
    let displayList = showAll[gender] ? list : list.slice(0, 10);
    
    let userRendered = false;

    displayList.forEach((p, index) => {
        const isMe = currentUser && p.id === currentUser.id;
        if (isMe) userRendered = true;

        const div = document.createElement('div');
        div.className = `rank-item clickable ${isMe ? 'highlight-me' : ''}`;
        div.onclick = () => openModal(p.id);
        div.innerHTML = `<span>#${index + 1}</span><span>${p.name} ${isMe ? '(You)' : ''}</span><span>${p.rating}</span>`;
        container.appendChild(div);
    });

    // ALWAYS SHOW LOGGED IN USER AT THE BOTTOM IF NOT IN TOP 10
    if (currentUser && currentUser.gender === gender && !userRendered) {
        let userRank = list.findIndex(p => p.id === currentUser.id) + 1;
        
        // Add a separator
        const separator = document.createElement('div');
        separator.style.textAlign = 'center';
        separator.style.color = '#94a3b8';
        separator.innerText = '• • •';
        container.appendChild(separator);

        // Add the user
        const div = document.createElement('div');
        div.className = 'rank-item clickable highlight-me';
        div.onclick = () => openModal(currentUser.id);
        div.innerHTML = `<span>#${userRank}</span><span>${currentUser.name} (You)</span><span>${currentUser.rating}</span>`;
        container.appendChild(div);
    }
}

window.toggleShowAll = function(gender) {
    showAll[gender] = !showAll[gender];
    document.getElementById(`btn-${gender}`).innerText = showAll[gender] ? "Show Less" : "Show All";
    renderLeaderboard();
};

window.openModal = function(id) {
    const p = profiles.find(x => x.id === id);
    if (!p) return;

    const modal = document.getElementById('profileModal');
    const details = document.getElementById('modal-details');
    
    let igHtml = p.instagram ? `<p style="color:var(--primary);"><strong>Instagram:</strong> @${p.instagram.replace('@','')}</p>` : '';

    details.innerHTML = `
        <img src="${p.image}" style="width:100%; border-radius:10px; max-height:300px; object-fit:cover;">
        <h2>${p.name} (${p.gender})</h2>
        ${igHtml}
        <p><strong>Rating:</strong> ${p.rating} | <strong>Record:</strong> ${p.wins}W - ${p.losses}L</p>
        <p>${p.bio || "No bio provided."}</p>
    `;
    
    modal.style.display = "block";
};

window.closeModal = () => document.getElementById('profileModal').style.display = "none";

window.onclick = (event) => {
    if (event.target == document.getElementById('profileModal')) closeModal();
};

// --- KEYBOARD & SWIPE LOGIC (Unchanged) ---
document.addEventListener('keydown', (e) => {
    const arena = document.getElementById('arena');
    if (arena.style.display !== 'none' && arena.style.display !== '') {
        if (e.key === "ArrowLeft") handleVote('left');
        if (e.key === "ArrowRight") handleVote('right');
    }
});

let touchStartX = 0;
let touchStartY = 0;

document.addEventListener('touchstart', (e) => {
    touchStartX = e.changedTouches[0].screenX;
    touchStartY = e.changedTouches[0].screenY;
}, { passive: true });

document.addEventListener('touchend', (e) => {
    const touchEndX = e.changedTouches[0].screenX;
    const touchEndY = e.changedTouches[0].screenY;
    const diffX = touchEndX - touchStartX;
    const diffY = touchEndY - touchStartY;

    if (Math.abs(diffX) > Math.abs(diffY) && Math.abs(diffX) > 70) {
        const arena = document.getElementById('arena');
        if (arena.style.display !== 'none' && arena.style.display !== '') {
            if (diffX < 0) { handleVote('left'); triggerVisualFeedback('left'); } 
            else { handleVote('right'); triggerVisualFeedback('right'); }
        }
    }
}, { passive: true });

function triggerVisualFeedback(side) {
    const card = document.getElementById(`card-${side}`);
    if (card) {
        card.style.transition = "transform 0.1s";
        card.style.transform = "scale(1.05)";
        setTimeout(() => card.style.transform = "scale(1)", 100);
    }
}