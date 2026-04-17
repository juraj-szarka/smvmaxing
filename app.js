// --- SUPABASE SETUP ---
const supabaseUrl = 'https://gdjvyfqljjhnaalqdyny.supabase.co'; // <-- Paste your URL here
const supabaseKey = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImdkanZ5ZnFsampobmFhbHFkeW55Iiwicm9sZSI6ImFub24iLCJpYXQiOjE3NzY0MTMyOTksImV4cCI6MjA5MTk4OTI5OX0.hMaNw-3dLGtO_kRWRI9cwxDHlVeDrh9pvkziUct3zpQ';    // <-- Paste your Anon Key here
const supabaseClient = window.supabase.createClient(supabaseUrl, supabaseKey);

// Global State
let profiles = [];
let currentLeft, currentRight;
let currentFilter = 'all';
let showAll = { male: false, female: false };
const K = 32;

// --- STARTUP & FETCHING ---

async function initApp() {
    await fetchProfiles();
    showSection('arena'); 
}

async function fetchProfiles() {
    const { data, error } = await supabaseClient.from('profiles').select('*');
    if (error) {
        console.error("Error fetching from Supabase:", error);
        return;
    }
    profiles = data || [];
    
    // Refresh UI if needed
    if (document.getElementById('arena').style.display !== 'none') refreshArena();
    if (document.getElementById('leaderboard').style.display !== 'none') renderLeaderboard();
}

// --- NAVIGATION ---

window.showSection = function(sectionId) {
    document.querySelectorAll('.section').forEach(s => s.style.display = 'none');
    document.getElementById(sectionId).style.display = 'block';
    if (sectionId === 'arena') refreshArena();
    if (sectionId === 'leaderboard') renderLeaderboard();
};

// --- FILTERING ---

window.changeCategory = function(val) {
    currentFilter = val;
    if (document.getElementById('arena').style.display !== 'none') {
        refreshArena();
    }
};

// --- ADDING PROFILES ---

window.addProfile = async function() {
    const name = document.getElementById('newName').value;
    const gender = document.getElementById('newGender').value;
    const bio = document.getElementById('newBio').value;
    const img = document.getElementById('newImage').value;
    const msg = document.getElementById('add-message');

    if (!name || !img) return alert("Please fill in at least the name and image URL!");

    msg.innerText = "Saving to database...";
    msg.style.color = "blue";

    // Insert into Supabase (Rating, wins, and losses default automatically based on your schema)
    const { data, error } = await supabaseClient.from('profiles').insert([
        { name: name, gender: gender, bio: bio, image: img }
    ]).select();

    if (error) {
        console.error("Error inserting:", error);
        msg.innerText = "Error saving profile!";
        msg.style.color = "red";
        return;
    }

    if (data && data.length > 0) {
        profiles.push(data[0]); // Add the real DB record (with generated ID) to local state
    }

    // Clear form
    document.getElementById('newName').value = '';
    document.getElementById('newBio').value = '';
    document.getElementById('newImage').value = '';
    
    msg.innerText = "Added successfully!";
    msg.style.color = "green";
    setTimeout(() => msg.innerText = "", 2000);

    if (document.getElementById('arena').style.display !== 'none') refreshArena();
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

    // Calculate new ratings locally
    win.rating = Math.round(win.rating + K * (1 - expW));
    lose.rating = Math.round(lose.rating + K * (0 - expL));
    win.wins++;
    lose.losses++;

    // Optimistic UI Update: Load next pair instantly so the user doesn't wait for the database
    loadNextPair();

    // Background Database Sync
    await supabaseClient.from('profiles').update({ rating: win.rating, wins: win.wins }).eq('id', win.id);
    await supabaseClient.from('profiles').update({ rating: lose.rating, losses: lose.losses }).eq('id', lose.id);
};

function refreshArena() {
    const arenaGrid = document.getElementById('vote-controls');
    const emptyState = document.getElementById('empty-state');

    let filteredProfiles = profiles.filter(p => currentFilter === 'all' || p.gender === currentFilter);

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
    let filteredProfiles = profiles.filter(p => currentFilter === 'all' || p.gender === currentFilter);
    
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

    displayList.forEach((p, index) => {
        const div = document.createElement('div');
        div.className = 'rank-item clickable';
        div.onclick = () => openModal(p.id);
        div.innerHTML = `<span>#${index + 1}</span><span>${p.name}</span><span>${p.rating}</span>`;
        container.appendChild(div);
    });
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
    
    details.innerHTML = `
        <img src="${p.image}" style="width:100%; border-radius:10px; max-height:300px; object-fit:cover;">
        <h2>${p.name} (${p.gender})</h2>
        <p><strong>Rating:</strong> ${p.rating} | <strong>Record:</strong> ${p.wins}W - ${p.losses}L</p>
        <p>${p.bio || "No bio provided."}</p>
    `;
    
    document.getElementById('delete-btn').onclick = () => deleteProfile(id);
    modal.style.display = "block";
};

window.deleteProfile = async function(id) {
    if(confirm("Are you sure you want to delete this profile?")) {
        
        // Optimistic UI update
        profiles = profiles.filter(p => p.id !== id);
        closeModal();
        renderLeaderboard();
        if (document.getElementById('arena').style.display !== 'none') {
            refreshArena();
        }

        // Database delete
        const { error } = await supabaseClient.from('profiles').delete().eq('id', id);
        if (error) {
            console.error("Error deleting:", error);
            alert("Database delete failed. Please refresh the page.");
        }
    }
};

window.closeModal = () => document.getElementById('profileModal').style.display = "none";

window.onclick = (event) => {
    if (event.target == document.getElementById('profileModal')) closeModal();
};

// --- KEYBOARD SHORTCUTS ---

document.addEventListener('keydown', (e) => {
    const arena = document.getElementById('arena');
    if (arena.style.display !== 'none' && arena.style.display !== '') {
        if (e.key === "ArrowLeft") handleVote('left');
        if (e.key === "ArrowRight") handleVote('right');
    }
});

// Run startup tasks
initApp();

// --- ORIENTATION & SWIPE LOGIC ---

// This function hides the welcome overlay and sets the filter
window.setInitialOrientation = function(val) {
    currentFilter = val;
    document.getElementById('genderFilter').value = val;
    document.getElementById('orientation-overlay').style.display = 'none';
    refreshArena();
};

let touchStartX = 0;
let touchStartY = 0;

// Listen to the whole document so the user can swipe anywhere
document.addEventListener('touchstart', (e) => {
    touchStartX = e.changedTouches[0].screenX;
    touchStartY = e.changedTouches[0].screenY;
}, { passive: true });

document.addEventListener('touchend', (e) => {
    const touchEndX = e.changedTouches[0].screenX;
    const touchEndY = e.changedTouches[0].screenY;
    
    const diffX = touchEndX - touchStartX;
    const diffY = touchEndY - touchStartY;

    // Check if the movement was mostly horizontal and long enough (70px)
    if (Math.abs(diffX) > Math.abs(diffY) && Math.abs(diffX) > 70) {
        // Only trigger if we are currently looking at the voting arena
        const arena = document.getElementById('arena');
        if (arena.style.display !== 'none' && arena.style.display !== '') {
            if (diffX < 0) {
                handleVote('left'); // Swiped Left
                triggerVisualFeedback('left');
            } else {
                handleVote('right'); // Swiped Right
                triggerVisualFeedback('right');
            }
        }
    }
}, { passive: true });

// Adds a quick "pop" effect to the card when swiped
function triggerVisualFeedback(side) {
    const card = document.getElementById(`card-${side}`);
    if (card) {
        card.style.transition = "transform 0.1s";
        card.style.transform = "scale(1.05)";
        setTimeout(() => card.style.transform = "scale(1)", 100);
    }
}