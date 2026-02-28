const API_BASE = "";

const change = document.getElementById("change");
const signupButton = document.getElementById("signupButton");
const index = document.getElementById("index");
const library = document.getElementById("library");
const contact = document.getElementById("contact");
const aboutMe = document.getElementById("aboutMe");
const uploadBookButton = document.getElementById("uploadBookButton");

const grid = document.getElementById("booksGrid");
const statusMessage = document.getElementById("statusMessage");
const searchInput = document.getElementById("searchInput");
const categoryFilter = document.getElementById("categoryFilter");
const sortAZBtn = document.getElementById("sortAZBtn");
const sortZABtn = document.getElementById("sortZABtn");

const modal = document.getElementById("bookModal");
const modalTitle = document.getElementById("modalTitle");
const modalDesc = document.getElementById("modalDesc");
const modalImage = document.getElementById("modalImage");
const closeModal = document.getElementById("closeModal");
const adminActions = document.getElementById("adminActions");
const editBookBtn = document.getElementById("editBookBtn");
const deleteBookBtn = document.getElementById("deleteBookBtn");
const editBookForm = document.getElementById("editBookForm");
const editTitle = document.getElementById("editTitle");
const editAuthor = document.getElementById("editAuthor");
const editCategory = document.getElementById("editCategory");
const editDescription = document.getElementById("editDescription");

const currentUser = parseUser();
const isAdmin = !!(currentUser && currentUser.role === "admin");
const token = localStorage.getItem("bookly_token") || "";

const state = {
  q: "",
  category: "all",
  sort: "az",
  books: [],
  activeBook: null
};

function parseUser() {
  try {
    return JSON.parse(localStorage.getItem("bookly_user") || "null");
  } catch (_err) {
    return null;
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

window.addEventListener("load", () => {
  dischangeAnimation();
  loadCategories();
  loadBooks();

  if (!isAdmin) {
    uploadBookButton.style.display = "none";
  }
});

signupButton.addEventListener("click", () => transitionTo("login.html"));
index.addEventListener("click", () => transitionTo("index.html"));
library.addEventListener("click", () => transitionTo("library.html"));
contact.addEventListener("click", () => transitionTo("contact.html"));
aboutMe.addEventListener("click", () => transitionTo("about-me.html"));
uploadBookButton.addEventListener("click", () => transitionTo("upload.html"));

searchInput.addEventListener("input", () => {
  state.q = searchInput.value.trim();
  loadBooks();
});

categoryFilter.addEventListener("change", () => {
  state.category = categoryFilter.value;
  loadBooks();
});

sortAZBtn.addEventListener("click", () => {
  state.sort = "az";
  loadBooks();
});

sortZABtn.addEventListener("click", () => {
  state.sort = "za";
  loadBooks();
});

closeModal.addEventListener("click", closeBookModal);

window.addEventListener("click", (e) => {
  if (e.target === modal) {
    closeBookModal();
  }
});

editBookBtn.addEventListener("click", () => {
  if (!state.activeBook) {
    return;
  }
  editTitle.value = state.activeBook.title;
  editAuthor.value = state.activeBook.author;
  editCategory.value = state.activeBook.categorySlug;
  editDescription.value = state.activeBook.description || "";
  editBookForm.style.display = "block";
});

deleteBookBtn.addEventListener("click", async () => {
  if (!isAdmin || !state.activeBook) {
    return;
  }
  const confirmed = window.confirm(`Delete "${state.activeBook.title}"?`);
  if (!confirmed) {
    return;
  }

  try {
    const res = await fetch(`${API_BASE}/api/books/${state.activeBook.id}`, {
      method: "DELETE",
      headers: { Authorization: `Bearer ${token}` }
    });
    const data = await res.json();
    if (!res.ok) {
      alert(data.error || "Failed to delete book.");
      return;
    }
    closeBookModal();
    loadBooks();
  } catch (_err) {
    alert("Server error while deleting.");
  }
});

editBookForm.addEventListener("submit", async (event) => {
  event.preventDefault();
  if (!isAdmin || !state.activeBook) {
    return;
  }

  const payload = {
    title: editTitle.value.trim(),
    author: editAuthor.value.trim(),
    category: editCategory.value.trim(),
    description: editDescription.value.trim()
  };

  if (!payload.title || !payload.author || !payload.category) {
    alert("Title, author and category are required.");
    return;
  }

  try {
    const res = await fetch(`${API_BASE}/api/books/${state.activeBook.id}`, {
      method: "PUT",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${token}`
      },
      body: JSON.stringify(payload)
    });
    const data = await res.json();
    if (!res.ok) {
      alert(data.error || "Failed to update book.");
      return;
    }
    state.activeBook = data;
    openBookModal(data);
    loadBooks();
  } catch (_err) {
    alert("Server error while updating.");
  }
});

async function loadCategories() {
  try {
    const res = await fetch(`${API_BASE}/api/categories`);
    if (!res.ok) {
      throw new Error("Failed to load categories");
    }

    const categories = await res.json();
    categoryFilter.innerHTML = '<option value="all">All categories</option>';
    categories.forEach((category) => {
      const option = document.createElement("option");
      option.value = category.slug;
      option.textContent = category.name;
      categoryFilter.appendChild(option);
    });
  } catch (_err) {
    statusMessage.textContent = "Could not load categories.";
  }
}

async function loadBooks() {
  try {
    statusMessage.textContent = "Loading books...";
    const params = new URLSearchParams({
      q: state.q,
      category: state.category,
      sort: state.sort
    });

    const res = await fetch(`${API_BASE}/api/books?${params.toString()}`);
    if (!res.ok) {
      throw new Error("Failed to load books");
    }

    state.books = await res.json();
    renderBooks();
  } catch (_err) {
    grid.innerHTML = "";
    statusMessage.textContent = "Could not fetch books from server.";
  }
}

function renderBooks() {
  grid.innerHTML = "";

  if (state.books.length === 0) {
    statusMessage.textContent = "No books match your current filters.";
    return;
  }

  statusMessage.textContent = `${state.books.length} book(s) found.`;

  state.books.forEach((book) => {
    const card = document.createElement("div");
    card.className = "book-card";
    card.dataset.id = String(book.id);

    const safeImg = book.imageUrl || "images/book-group-2.jpg";

    card.innerHTML = `
      <img src="${safeImg}" alt="${escapeHtml(book.title)}" class="book-image">
      <h3>${escapeHtml(book.title)}</h3>
      <p>${escapeHtml(book.author)}</p>
      <p>${escapeHtml(book.categoryName)}</p>
    `;

    card.addEventListener("click", () => openBookModal(book));
    grid.appendChild(card);
  });
}

function openBookModal(book) {
  state.activeBook = book;
  modalTitle.textContent = `${book.title} by ${book.author}`;
  modalDesc.textContent = book.description || `Category: ${book.categoryName}`;
  modalImage.src = book.imageUrl || "images/book-group-2.jpg";
  modalImage.alt = book.title;

  editBookForm.style.display = "none";
  if (isAdmin) {
    adminActions.style.display = "flex";
  } else {
    adminActions.style.display = "none";
  }

  modal.classList.add("show");
}

function closeBookModal() {
  editBookForm.style.display = "none";
  modal.classList.remove("show");
}

function escapeHtml(value) {
  return String(value)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}
