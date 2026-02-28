const API_BASE = "";

const change = document.getElementById("change");
const index = document.getElementById("index");
const library = document.getElementById("library");
const contact = document.getElementById("contact");
const aboutMe = document.getElementById("aboutMe");
const logoutButton = document.getElementById("logoutButton");

const form = document.getElementById("uploadForm");
const message = document.getElementById("message");

function showMessage(text, type = "") {
    message.textContent = text;
    message.className = "message";
    if (type) {
        message.classList.add(type);
    }
}

function transitionTo(url) {
    change.style.display = "block";
    change.style.width = "100%";
    setTimeout(() => {
        window.location.href = url;
    }, 500);
}

function dischangeAnimation() {
    setTimeout(() => {
        change.style.width = "0vw";
    }, 1);
}

function requireAuth() {
    const token = localStorage.getItem("bookly_token");
    const userRaw = localStorage.getItem("bookly_user");
    if (!token) {
        alert("Please login first.");
        window.location.href = "login.html";
        return null;
    }
    try {
        const user = JSON.parse(userRaw || "null");
        if (!user || user.role !== "admin") {
            alert("Only admins can upload books.");
            window.location.href = "library.html";
            return null;
        }
    } catch (_err) {
        alert("Please login again.");
        window.location.href = "login.html";
        return null;
    }
    return token;
}

window.addEventListener("load", () => {
    dischangeAnimation();
    requireAuth();
});

index.addEventListener("click", () => transitionTo("index.html"));
library.addEventListener("click", () => transitionTo("library.html"));
contact.addEventListener("click", () => transitionTo("contact.html"));
aboutMe.addEventListener("click", () => transitionTo("about-me.html"));

logoutButton.addEventListener("click", () => {
    localStorage.removeItem("bookly_token");
    localStorage.removeItem("bookly_user");
    transitionTo("login.html");
});

form.addEventListener("submit", async (event) => {
    event.preventDefault();

    const token = requireAuth();
    if (!token) {
        return;
    }

    const formData = new FormData(form);

    if (!formData.get("title") || !formData.get("author") || !formData.get("category")) {
        showMessage("Title, author, and category are required.", "error");
        return;
    }

    try {
        showMessage("Uploading book...");
        const res = await fetch(`${API_BASE}/api/books`, {
            method: "POST",
            headers: {
                Authorization: `Bearer ${token}`
            },
            body: formData
        });

        const data = await res.json();
        if (!res.ok) {
            showMessage(data.error || "Failed to upload book.", "error");
            return;
        }

        showMessage(`Uploaded: ${data.title}`, "success");
        form.reset();
    } catch (_err) {
        showMessage("Server error while uploading book.", "error");
    }
});
