
const $ = selector => document.querySelector(selector);

const wishes = [
  "May your year be filled with happiness, courage and beautiful memories. 🎂",
  "Keep growing, smiling and believing in yourself. Happy Birthday! 💗",
  "May every new day bring you closer to your dreams. ✨",
  "You deserve kindness, peace and countless reasons to smile. 🌷",
  "May this year bring new opportunities and wonderful surprises. 🦋"
];

async function api(url, body) {
  const response = await fetch(url, {
    method: body ? 'POST' : 'GET',
    headers: body ? { 'Content-Type': 'application/json' } : {},
    body: body ? JSON.stringify(body) : undefined
  });

  const data = await response.json();

  if (!response.ok) {
    throw new Error(data.error || 'Something went wrong.');
  }

  return data;
}

// Show personalized profile
function showProfile(profile) {
  $('#profileSetup').hidden = true;
  $('#adminLogin').hidden = true;
  $('#admin').hidden = true;
  $('#app').hidden = false;

  $('#hello').textContent = `Hello, ${profile.name} ♡`;

  const today = new Date();
  const dob = new Date(`${profile.dob}T12:00:00`);

  const isBirthday =
    today.getDate() === dob.getDate() &&
    today.getMonth() === dob.getMonth();

  $('#birthday').hidden = !isBirthday;

  if (isBirthday) {
    $('#birthdayName').textContent = profile.name;

    const key = `birthday-${profile.dob}-${today.getFullYear()}`;
    let wishIndex = Number(localStorage.getItem(key));

    if (!Number.isInteger(wishIndex) || wishIndex < 0) {
      wishIndex = Math.floor(Math.random() * wishes.length);
      localStorage.setItem(key, String(wishIndex));
    }

    $('#wish').textContent = wishes[wishIndex % wishes.length];
  }
}

// Load saved profile
async function loadProfile() {
  try {
    const data = await api('/api/profile');

    if (data.profile) {
      showProfile(data.profile);
    }
  } catch (error) {
    $('#profileError').textContent = error.message;
  }
}

// Create or update profile
$('#profileForm').onsubmit = async event => {
  event.preventDefault();

  try {
    const profile = {
      name: $('#profileName').value.trim(),
      dob: $('#profileDob').value
    };

    await api('/api/profile', profile);

    showProfile(profile);
  } catch (error) {
    $('#profileError').textContent = error.message;
  }
};

// Edit profile
$('#changeProfile').onclick = async () => {
  try {
    const data = await api('/api/profile');

    if (data.profile) {
      $('#profileName').value = data.profile.name;
      $('#profileDob').value = data.profile.dob;
    }

    $('#app').hidden = true;
    $('#profileSetup').hidden = false;
  } catch (error) {
    alert(error.message);
  }
};

// Chat message bubble
function bubble(message, type) {
  const element = document.createElement('div');
  element.className = `bubble ${type}`;
  element.textContent = message;

  $('#messages').append(element);
  element.scrollIntoView({ behavior: 'smooth' });
}

// Photo upload
let selectedImage = null;

$('#photoInput').onchange = event => {
  const file = event.target.files?.[0];

  if (!file) return;

  if (file.size > 5 * 1024 * 1024) {
    alert('Photo 5 MB se chhoti honi chahiye.');
    event.target.value = '';
    return;
  }

  if (!['image/jpeg', 'image/png', 'image/webp', 'image/gif'].includes(file.type)) {
    alert('JPG, PNG, WEBP ya GIF photo select karo.');
    event.target.value = '';
    return;
  }

  const reader = new FileReader();

  reader.onload = () => {
    selectedImage = reader.result;
    $('#previewImage').src = selectedImage;
    $('#photoPreview').hidden = false;
  };

  reader.readAsDataURL(file);
};

// Remove selected photo
$('#removePhoto').onclick = () => {
  selectedImage = null;
  $('#photoInput').value = '';
  $('#previewImage').removeAttribute('src');
  $('#photoPreview').hidden = true;
};

// Send message and photo to AI
async function sendMessage(message, image) {
  if (message) {
    bubble(message, 'user');
  }

  if (image) {
    const photo = document.createElement('img');
    photo.src = image;
    photo.className = 'sent-photo';
    photo.alt = 'Uploaded question';

    $('#messages').append(photo);
  }

  const waiting = document.createElement('div');
  waiting.className = 'bubble bot';
  waiting.textContent = 'Thinking…';

  $('#messages').append(waiting);

  try {
    const result = await api('/api/chat', {
      message,
      image
    });

    waiting.textContent = result.answer;
  } catch (error) {
    waiting.textContent = error.message;
  }
}

// Chat form
$('#chatForm').onsubmit = event => {
  event.preventDefault();

  const message = $('#message').value.trim();
  const image = selectedImage;

  if (!message && !image) return;

  $('#message').value = '';
  selectedImage = null;
  $('#photoInput').value = '';
  $('#photoPreview').hidden = true;

  sendMessage(message, image);
};

// Feature tiles
document.querySelectorAll('.tile').forEach(tile => {
  tile.onclick = () => {
    $('#message').value = tile.dataset.prompt;
    $('#message').focus();
  };
});

// Owner Access button
$('#openAdminLogin').onclick = () => {
  $('#profileSetup').hidden = true;
  $('#app').hidden = true;
  $('#admin').hidden = true;
  $('#adminLogin').hidden = false;
  $('#adminLoginError').textContent = '';
};

// Admin login
$('#adminLoginForm').onsubmit = async event => {
  event.preventDefault();

  try {
    await api('/api/admin/login', {
      password: $('#adminPassword').value
    });

    $('#profileSetup').hidden = true;
    $('#app').hidden = true;
    $('#adminLogin').hidden = true;
    $('#admin').hidden = false;
    $('#adminPassword').value = '';
  } catch (error) {
    $('#adminLoginError').textContent = error.message;
  }
};

// Admin password update
$('#passwordForm').onsubmit = async event => {
  event.preventDefault();

  try {
    await api('/api/admin/password', {
      newPassword: $('#newPassword').value
    });

    $('#adminMsg').textContent = 'Admin password updated.';
    $('#newPassword').value = '';
  } catch (error) {
    $('#adminMsg').textContent = error.message;
  }
};

// Admin logout
$('#adminLogout').onclick = async () => {
  try {
    await api('/api/admin/logout', {});
    location.reload();
  } catch (error) {
    $('#adminMsg').textContent = error.message;
  }
};

// Close user session
$('#logout').onclick = async () => {
  try {
    await api('/api/logout', {});
    location.reload();
  } catch (error) {
    alert(error.message);
  }
};

// Start application
loadProfile();
