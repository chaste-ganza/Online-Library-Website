const express = require("express");
const path = require("path");
const fs = require("fs");
const sqlite3 = require("sqlite3").verbose();
const multer = require("multer");
const bcrypt = require("bcryptjs");
const jwt = require("jsonwebtoken");

const app = express();
const PORT = process.env.PORT || 3000;
const JWT_SECRET = process.env.JWT_SECRET || "change-this-in-production";

const dataDir = path.join(__dirname, "data");
const uploadsDir = path.join(__dirname, "uploads");
const dbPath = path.join(dataDir, "library.db");

if (!fs.existsSync(dataDir)) {
  fs.mkdirSync(dataDir, { recursive: true });
}
if (!fs.existsSync(uploadsDir)) {
  fs.mkdirSync(uploadsDir, { recursive: true });
}

const db = new sqlite3.Database(dbPath);

function run(sql, params = []) {
  return new Promise((resolve, reject) => {
    db.run(sql, params, function onRun(err) {
      if (err) {
        reject(err);
        return;
      }
      resolve(this);
    });
  });
}

function get(sql, params = []) {
  return new Promise((resolve, reject) => {
    db.get(sql, params, (err, row) => {
      if (err) {
        reject(err);
        return;
      }
      resolve(row);
    });
  });
}

function all(sql, params = []) {
  return new Promise((resolve, reject) => {
    db.all(sql, params, (err, rows) => {
      if (err) {
        reject(err);
        return;
      }
      resolve(rows);
    });
  });
}

function slugify(input) {
  return String(input || "")
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

async function columnExists(table, column) {
  const columns = await all(`PRAGMA table_info(${table})`);
  return columns.some((col) => col.name === column);
}

function parseJsonSafe(value, fallback = {}) {
  try {
    return JSON.parse(value);
  } catch (_err) {
    return fallback;
  }
}

function safeDeleteUpload(imageUrl) {
  if (!imageUrl || !imageUrl.startsWith("/uploads/")) {
    return;
  }

  const fileName = imageUrl.replace("/uploads/", "");
  const filePath = path.join(uploadsDir, fileName);
  if (fs.existsSync(filePath)) {
    fs.unlinkSync(filePath);
  }
}

async function ensureCategory(categoryValue) {
  const raw = String(categoryValue || "").trim();
  if (!raw) {
    throw new Error("Category is required.");
  }

  const slug = slugify(raw);
  const bySlug = await get("SELECT id, name, slug FROM categories WHERE slug = ?", [slug]);
  if (bySlug) {
    return bySlug;
  }

  const byName = await get("SELECT id, name, slug FROM categories WHERE lower(name) = lower(?)", [raw]);
  if (byName) {
    return byName;
  }

  const prettyName = raw
    .split("-")
    .map((piece) => piece.charAt(0).toUpperCase() + piece.slice(1))
    .join(" ");

  await run("INSERT INTO categories (name, slug) VALUES (?, ?)", [prettyName, slug]);
  return get("SELECT id, name, slug FROM categories WHERE slug = ?", [slug]);
}

async function getBookById(id) {
  return get(
    `SELECT
       b.id,
       b.title,
       b.author,
       b.description,
       b.image_url AS imageUrl,
       b.created_at AS createdAt,
       b.updated_at AS updatedAt,
       c.id AS categoryId,
       c.name AS categoryName,
       c.slug AS categorySlug
     FROM books b
     INNER JOIN categories c ON c.id = b.category_id
     WHERE b.id = ?`,
    [id]
  );
}

async function upsertSiteContent(slug, contentObject) {
  await run(
    "INSERT OR IGNORE INTO site_content (slug, content_json) VALUES (?, ?)",
    [slug, JSON.stringify(contentObject)]
  );
}

async function initDb() {
  await run("PRAGMA foreign_keys = ON");

  await run(`
    CREATE TABLE IF NOT EXISTS users (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      first_name TEXT NOT NULL,
      last_name TEXT NOT NULL,
      username TEXT NOT NULL,
      email TEXT NOT NULL UNIQUE,
      password_hash TEXT NOT NULL,
      role TEXT NOT NULL DEFAULT 'user',
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    )
  `);

  await run(`
    CREATE TABLE IF NOT EXISTS categories (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL UNIQUE,
      slug TEXT NOT NULL UNIQUE
    )
  `);

  await run(`
    CREATE TABLE IF NOT EXISTS books (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      title TEXT NOT NULL,
      author TEXT NOT NULL,
      description TEXT,
      category_id INTEGER NOT NULL,
      image_url TEXT,
      created_by INTEGER,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now')),
      FOREIGN KEY(category_id) REFERENCES categories(id),
      FOREIGN KEY(created_by) REFERENCES users(id)
    )
  `);

  await run(`
    CREATE TABLE IF NOT EXISTS site_content (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      slug TEXT NOT NULL UNIQUE,
      content_json TEXT NOT NULL,
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    )
  `);

  if (!(await columnExists("users", "role"))) {
    await run("ALTER TABLE users ADD COLUMN role TEXT NOT NULL DEFAULT 'user'");
  }

  if (!(await columnExists("books", "updated_at"))) {
    await run("ALTER TABLE books ADD COLUMN updated_at TEXT");
  }

  await run("UPDATE users SET role = 'user' WHERE role IS NULL OR role = ''");
  await run("UPDATE books SET updated_at = created_at WHERE updated_at IS NULL OR updated_at = ''");

  const baseCategories = [
    { name: "Literary Fiction", slug: "literary-fiction" },
    { name: "Mystery", slug: "mystery" },
    { name: "Science Fiction", slug: "science-fiction" },
    { name: "Science & Technology", slug: "science-tech" },
    { name: "Business", slug: "business" },
    { name: "Classics", slug: "classics" }
  ];

  for (const category of baseCategories) {
    await run("INSERT OR IGNORE INTO categories (name, slug) VALUES (?, ?)", [category.name, category.slug]);
  }

  const bookCount = await get("SELECT COUNT(*) AS count FROM books");
  if (bookCount && bookCount.count === 0) {
    const seedPath = path.join(__dirname, "data", "books.seed.json");
    const seedBooks = parseJsonSafe(fs.readFileSync(seedPath, "utf8"), []);

    for (const book of seedBooks) {
      const category = await ensureCategory(book.category);
      await run(
        `INSERT INTO books (title, author, description, category_id, image_url)
         VALUES (?, ?, ?, ?, ?)`,
        [book.title, book.author, book.description || "", category.id, book.image_url || null]
      );
    }
  }

  const aboutContent = {
    heroTitle: "Welcome to Our Library",
    heroText:
      "Bookly is an online library built to make reading discovery simple, organized, and enjoyable for everyone.",
    whoTitle: "Who we are?",
    whoText:
      "Bookly is an online library created for book lovers who enjoy discovering and exploring new reads.",
    missionTitle: "Our Mission",
    missionText:
      "Our mission is to promote a culture of reading and lifelong learning by providing quality books and easy access to information.",
    offersTitle: "What We Offer",
    offers: [
      "A large collection of fiction and non-fiction books",
      "Educational and reference materials for students",
      "Books for children, young adults, and adults",
      "A comfortable space for reading, studying, and research",
      "A simple digital system to explore books by category"
    ],
    valuesTitle: "Our Values",
    values: [
      { title: "Knowledge", text: "We believe access to knowledge empowers individuals and communities." },
      { title: "Inclusivity", text: "Our library is designed for readers of all ages and backgrounds." },
      { title: "Innovation", text: "We use modern digital tools to improve reading and learning access." },
      { title: "Creativity", text: "Books inspire imagination, curiosity, and critical thinking." }
    ],
    creatorTitle: "Meet the Creator",
    creatorName: "Ganza Chaste",
    creatorBio:
      "Student and aspiring web developer passionate about design, technology, and meaningful digital experiences.",
    ctaTitle: "Join Our Reading Journey",
    ctaText: "Whether you are a student or book lover, Bookly welcomes you to explore, learn, and grow."
  };

  const contactContent = {
    heroTitle: "Get in Touch",
    heroSubtitle: "Have a question, feedback, or just want to say hello? We'd love to hear from you.",
    infoTitle: "Contact Information",
    email: "gchaste23@gmail.com",
    phone: "+250 788 664 326",
    location: "Nyabihu Rwanda",
    notice:
      "This contact page is part of a Web User Interface project. Messages sent here are for demonstration purposes only.",
    footer: "© 2026 Bookly Library. Designed for Web User Interface Assignment."
  };

  await upsertSiteContent("about", aboutContent);
  await upsertSiteContent("contact", contactContent);
}

function authRequired(req, res, next) {
  const authHeader = req.headers.authorization || "";
  const token = authHeader.startsWith("Bearer ") ? authHeader.slice(7) : "";

  if (!token) {
    res.status(401).json({ error: "Missing auth token." });
    return;
  }

  try {
    const payload = jwt.verify(token, JWT_SECRET);
    req.user = payload;
    next();
  } catch (_err) {
    res.status(401).json({ error: "Invalid or expired token." });
  }
}

function adminRequired(req, res, next) {
  if (!req.user || req.user.role !== "admin") {
    res.status(403).json({ error: "Admin access required." });
    return;
  }
  next();
}

const storage = multer.diskStorage({
  destination: (_req, _file, cb) => cb(null, uploadsDir),
  filename: (_req, file, cb) => {
    const ext = path.extname(file.originalname).toLowerCase();
    const base = path.basename(file.originalname, ext).replace(/[^a-z0-9_-]+/gi, "-").toLowerCase();
    cb(null, `${Date.now()}-${base}${ext}`);
  }
});

const upload = multer({
  storage,
  fileFilter: (_req, file, cb) => {
    if (!file.mimetype.startsWith("image/")) {
      cb(new Error("Only image files are allowed."));
      return;
    }
    cb(null, true);
  },
  limits: { fileSize: 5 * 1024 * 1024 }
});

app.use(express.json());
app.use(express.urlencoded({ extended: true }));
app.use("/uploads", express.static(uploadsDir));
app.use(express.static(__dirname));

app.get("/api/health", (_req, res) => {
  res.json({ ok: true, service: "bookly-api" });
});

app.get("/api/me", authRequired, async (req, res) => {
  try {
    const user = await get(
      `SELECT id, first_name, last_name, username, email, role
       FROM users
       WHERE id = ?`,
      [req.user.id]
    );

    if (!user) {
      res.status(404).json({ error: "User not found." });
      return;
    }

    res.json({
      id: user.id,
      firstName: user.first_name,
      lastName: user.last_name,
      username: user.username,
      email: user.email,
      role: user.role
    });
  } catch (_err) {
    res.status(500).json({ error: "Failed to fetch current user." });
  }
});

app.post("/api/auth/register", async (req, res) => {
  try {
    const { firstName, lastName, username, email, password } = req.body;

    if (!firstName || !lastName || !username || !email || !password) {
      res.status(400).json({ error: "All fields are required." });
      return;
    }

    const normalizedEmail = String(email).trim().toLowerCase();
    const existing = await get("SELECT id FROM users WHERE email = ?", [normalizedEmail]);
    if (existing) {
      res.status(409).json({ error: "Email already registered." });
      return;
    }

    const admins = await get("SELECT COUNT(*) AS count FROM users WHERE role = 'admin'");
    const role = admins && admins.count === 0 ? "admin" : "user";

    const passwordHash = await bcrypt.hash(password, 10);
    const result = await run(
      `INSERT INTO users (first_name, last_name, username, email, password_hash, role)
       VALUES (?, ?, ?, ?, ?, ?)`,
      [String(firstName).trim(), String(lastName).trim(), String(username).trim(), normalizedEmail, passwordHash, role]
    );

    res.status(201).json({
      id: result.lastID,
      role,
      message: "Registration successful."
    });
  } catch (_err) {
    res.status(500).json({ error: "Failed to register user." });
  }
});

app.post("/api/auth/login", async (req, res) => {
  try {
    const { email, password } = req.body;
    if (!email || !password) {
      res.status(400).json({ error: "Email and password are required." });
      return;
    }

    const normalizedEmail = String(email).trim().toLowerCase();
    const user = await get("SELECT * FROM users WHERE email = ?", [normalizedEmail]);
    if (!user) {
      res.status(401).json({ error: "Invalid credentials." });
      return;
    }

    const passwordOk = await bcrypt.compare(password, user.password_hash);
    if (!passwordOk) {
      res.status(401).json({ error: "Invalid credentials." });
      return;
    }

    const token = jwt.sign(
      {
        id: user.id,
        email: user.email,
        username: user.username,
        role: user.role
      },
      JWT_SECRET,
      { expiresIn: "7d" }
    );

    res.json({
      token,
      user: {
        id: user.id,
        firstName: user.first_name,
        lastName: user.last_name,
        username: user.username,
        email: user.email,
        role: user.role
      }
    });
  } catch (_err) {
    res.status(500).json({ error: "Failed to login." });
  }
});

app.get("/api/categories", async (_req, res) => {
  try {
    const categories = await all("SELECT id, name, slug FROM categories ORDER BY name ASC");
    res.json(categories);
  } catch (_err) {
    res.status(500).json({ error: "Failed to fetch categories." });
  }
});

app.get("/api/books", async (req, res) => {
  try {
    const q = String(req.query.q || "").trim().toLowerCase();
    const category = String(req.query.category || "all").trim().toLowerCase();
    const sort = String(req.query.sort || "az").trim().toLowerCase();

    const where = [];
    const params = [];

    if (q) {
      where.push("(lower(b.title) LIKE ? OR lower(b.author) LIKE ? OR lower(coalesce(b.description, '')) LIKE ?)");
      params.push(`%${q}%`, `%${q}%`, `%${q}%`);
    }

    if (category && category !== "all") {
      where.push("c.slug = ?");
      params.push(category);
    }

    let orderBy = "b.title ASC";
    if (sort === "za") {
      orderBy = "b.title DESC";
    } else if (sort === "newest") {
      orderBy = "b.created_at DESC";
    } else if (sort === "oldest") {
      orderBy = "b.created_at ASC";
    }

    const whereClause = where.length > 0 ? `WHERE ${where.join(" AND ")}` : "";

    const books = await all(
      `SELECT
         b.id,
         b.title,
         b.author,
         b.description,
         b.image_url AS imageUrl,
         b.created_at AS createdAt,
         b.updated_at AS updatedAt,
         c.id AS categoryId,
         c.name AS categoryName,
         c.slug AS categorySlug
       FROM books b
       INNER JOIN categories c ON c.id = b.category_id
       ${whereClause}
       ORDER BY ${orderBy}`,
      params
    );

    res.json(books);
  } catch (_err) {
    res.status(500).json({ error: "Failed to fetch books." });
  }
});

app.get("/api/books/:id", async (req, res) => {
  try {
    const id = Number(req.params.id);
    if (!Number.isInteger(id) || id <= 0) {
      res.status(400).json({ error: "Invalid book id." });
      return;
    }

    const book = await getBookById(id);
    if (!book) {
      res.status(404).json({ error: "Book not found." });
      return;
    }

    res.json(book);
  } catch (_err) {
    res.status(500).json({ error: "Failed to fetch book." });
  }
});

app.post("/api/books", authRequired, adminRequired, upload.single("coverImage"), async (req, res) => {
  try {
    const { title, author, description, category } = req.body;
    if (!title || !author || !category) {
      res.status(400).json({ error: "Title, author and category are required." });
      return;
    }

    const categoryRow = await ensureCategory(category);
    const imageUrl = req.file ? `/uploads/${req.file.filename}` : null;

    const result = await run(
      `INSERT INTO books (title, author, description, category_id, image_url, created_by)
       VALUES (?, ?, ?, ?, ?, ?)`,
      [String(title).trim(), String(author).trim(), String(description || "").trim(), categoryRow.id, imageUrl, req.user.id]
    );

    const created = await getBookById(result.lastID);
    res.status(201).json(created);
  } catch (_err) {
    res.status(500).json({ error: "Failed to create book." });
  }
});

app.put("/api/books/:id", authRequired, adminRequired, upload.single("coverImage"), async (req, res) => {
  try {
    const id = Number(req.params.id);
    if (!Number.isInteger(id) || id <= 0) {
      res.status(400).json({ error: "Invalid book id." });
      return;
    }

    const existing = await get("SELECT * FROM books WHERE id = ?", [id]);
    if (!existing) {
      res.status(404).json({ error: "Book not found." });
      return;
    }

    const nextTitle = String(req.body.title || existing.title).trim();
    const nextAuthor = String(req.body.author || existing.author).trim();
    const nextDescription = String(req.body.description ?? existing.description ?? "").trim();
    const categoryValue = String(req.body.category || "").trim();
    const categoryRow = categoryValue ? await ensureCategory(categoryValue) : await get("SELECT id FROM categories WHERE id = ?", [existing.category_id]);

    let nextImageUrl = existing.image_url;
    if (req.file) {
      safeDeleteUpload(existing.image_url);
      nextImageUrl = `/uploads/${req.file.filename}`;
    }

    await run(
      `UPDATE books
       SET title = ?, author = ?, description = ?, category_id = ?, image_url = ?, updated_at = datetime('now')
       WHERE id = ?`,
      [nextTitle, nextAuthor, nextDescription, categoryRow.id, nextImageUrl, id]
    );

    const updated = await getBookById(id);
    res.json(updated);
  } catch (_err) {
    res.status(500).json({ error: "Failed to update book." });
  }
});

app.delete("/api/books/:id", authRequired, adminRequired, async (req, res) => {
  try {
    const id = Number(req.params.id);
    if (!Number.isInteger(id) || id <= 0) {
      res.status(400).json({ error: "Invalid book id." });
      return;
    }

    const existing = await get("SELECT id, image_url FROM books WHERE id = ?", [id]);
    if (!existing) {
      res.status(404).json({ error: "Book not found." });
      return;
    }

    safeDeleteUpload(existing.image_url);
    await run("DELETE FROM books WHERE id = ?", [id]);
    res.json({ message: "Book deleted." });
  } catch (_err) {
    res.status(500).json({ error: "Failed to delete book." });
  }
});

app.get("/api/content/:slug", async (req, res) => {
  try {
    const slug = String(req.params.slug || "").trim().toLowerCase();
    const row = await get("SELECT slug, content_json AS contentJson, updated_at AS updatedAt FROM site_content WHERE slug = ?", [slug]);

    if (!row) {
      res.status(404).json({ error: "Content not found." });
      return;
    }

    res.json({
      slug: row.slug,
      content: parseJsonSafe(row.contentJson, {}),
      updatedAt: row.updatedAt
    });
  } catch (_err) {
    res.status(500).json({ error: "Failed to fetch content." });
  }
});

app.put("/api/content/:slug", authRequired, adminRequired, async (req, res) => {
  try {
    const slug = String(req.params.slug || "").trim().toLowerCase();
    const content = req.body && req.body.content;
    if (!content || typeof content !== "object" || Array.isArray(content)) {
      res.status(400).json({ error: "content object is required." });
      return;
    }

    await run(
      `INSERT INTO site_content (slug, content_json, updated_at)
       VALUES (?, ?, datetime('now'))
       ON CONFLICT(slug) DO UPDATE SET content_json = excluded.content_json, updated_at = datetime('now')`,
      [slug, JSON.stringify(content)]
    );

    res.json({ message: "Content updated." });
  } catch (_err) {
    res.status(500).json({ error: "Failed to update content." });
  }
});

app.use((err, _req, res, _next) => {
  if (err instanceof multer.MulterError) {
    res.status(400).json({ error: err.message });
    return;
  }

  if (err && err.message) {
    res.status(400).json({ error: err.message });
    return;
  }

  res.status(500).json({ error: "Unexpected server error." });
});

initDb()
  .then(() => {
    app.listen(PORT, () => {
      console.log(`Bookly server running at http://localhost:${PORT}`);
    });
  })
  .catch((err) => {
    console.error("Failed to initialize database:", err);
    process.exit(1);
  });
