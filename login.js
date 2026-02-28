const API_BASE = "";

const dischange = document.getElementById("dischange");
const backButton = document.getElementById("backButton");

const goToLogin = document.getElementById("goToLogin");
const goToRegister = document.getElementById("goToRegister");
const leftSection = document.getElementById("leftSection");
const rightSection = document.getElementById("rightSection");
const registrationForm = document.getElementById("registrationForm");
const loginForm = document.getElementById("loginForm");
const title = document.getElementById("title");
const formMessage = document.getElementById("formMessage");

function showMessage(message, type = "") {
    formMessage.textContent = message;
    formMessage.className = "form-message";
    if (type) {
        formMessage.classList.add(type);
    }
}

function dischangeAnimation() {
    setTimeout(() => {
        dischange.style.width = "0vw";
    }, 1);
}

window.addEventListener("load", () => {
    dischangeAnimation();
});

backButton.addEventListener("click", () => {
    dischange.style.width = "100vw";
    setTimeout(() => {
        window.location.href = "index.html";
    }, 600);
});

function animateFormSwitch(callback) {
    leftSection.style.position = "absolute";
    rightSection.style.position = "absolute";
    rightSection.style.right = "0";
    leftSection.style.width = "100vw";

    setTimeout(() => {
        callback();
        leftSection.style.width = "45vw";
    }, 500);
}

goToRegister.addEventListener("click", () => {
    animateFormSwitch(() => {
        loginForm.style.display = "none";
        title.textContent = "Registration Form";
        registrationForm.style.display = "block";
        showMessage("");
    });
});

goToLogin.addEventListener("click", () => {
    animateFormSwitch(() => {
        registrationForm.style.display = "none";
        title.textContent = "Login Form";
        loginForm.style.display = "block";
        showMessage("");
    });
});

registrationForm.addEventListener("submit", async (event) => {
    event.preventDefault();

    const payload = {
        firstName: document.getElementById("registerFirstName").value.trim(),
        lastName: document.getElementById("registerLastName").value.trim(),
        username: document.getElementById("registerUsername").value.trim(),
        email: document.getElementById("registerEmail").value.trim(),
        password: document.getElementById("registerPassword").value
    };

    if (!payload.firstName || !payload.lastName || !payload.username || !payload.email || !payload.password) {
        showMessage("Fill in all registration fields.", "error");
        return;
    }

    try {
        showMessage("Creating account...");
        const res = await fetch(`${API_BASE}/api/auth/register`, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify(payload)
        });

        const data = await res.json();
        if (!res.ok) {
            showMessage(data.error || "Failed to register.", "error");
            return;
        }

        showMessage("Registration successful. You can now login.", "success");
        goToLogin.click();
    } catch (_err) {
        showMessage("Server error while registering.", "error");
    }
});

loginForm.addEventListener("submit", async (event) => {
    event.preventDefault();

    const payload = {
        email: document.getElementById("loginEmail").value.trim(),
        password: document.getElementById("loginPassword").value
    };

    if (!payload.email || !payload.password) {
        showMessage("Email and password are required.", "error");
        return;
    }

    try {
        showMessage("Logging in...");
        const res = await fetch(`${API_BASE}/api/auth/login`, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify(payload)
        });

        const data = await res.json();
        if (!res.ok) {
            showMessage(data.error || "Invalid login.", "error");
            return;
        }

        localStorage.setItem("bookly_token", data.token);
        localStorage.setItem("bookly_user", JSON.stringify(data.user));

        showMessage("Login successful. Redirecting...", "success");
        setTimeout(() => {
            window.location.href = "upload.html";
        }, 600);
    } catch (_err) {
        showMessage("Server error while logging in.", "error");
    }
});
