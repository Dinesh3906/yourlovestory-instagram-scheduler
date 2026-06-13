import { kv } from '@vercel/kv';
import sqlite3 from 'sqlite3';
import { open } from 'sqlite';
import path from 'path';
import fs from 'fs';

// Resolve database path for local SQLite fallback
const BASE_DIR = process.cwd();
const DB_PATH = process.env.DB_PATH || path.join(BASE_DIR, 'posts.db');

// Helper to determine if we should use Vercel KV
const useKV = () => {
  return !!(process.env.KV_REST_API_URL && process.env.KV_REST_API_TOKEN);
};

// SQLite database connection helper
let dbConnection = null;
async function getSQLiteDB() {
  if (process.env.VERCEL === '1') {
    throw new Error(
      'Vercel KV (Redis) is not connected. In production, local SQLite database files cannot be created or modified because the environment filesystem is read-only. Please go to your Vercel Project Dashboard, navigate to the \'Storage\' tab, and connect Vercel KV to enable database operations.'
    );
  }
  if (dbConnection) return dbConnection;
  
  dbConnection = await open({
    filename: DB_PATH,
    driver: sqlite3.Database
  });
  
  // Initialize scheduler table if it doesn't exist
  await dbConnection.exec(`
    CREATE TABLE IF NOT EXISTS scheduler_queue (
      id TEXT PRIMARY KEY,
      image_url TEXT NOT NULL,
      caption TEXT,
      hashtags TEXT,
      keywords TEXT,
      created_at TEXT NOT NULL,
      scheduled_at TEXT NOT NULL,
      posted_at TEXT,
      status TEXT DEFAULT 'queued',
      error_message TEXT
    );
    CREATE TABLE IF NOT EXISTS settings (
      key TEXT PRIMARY KEY,
      value TEXT NOT NULL
    );
  `);
  
  return dbConnection;
}

// Database Abstraction Interface
export const db = {
  // Get all posts (queued, posted, failed)
  async getAllPosts() {
    if (useKV()) {
      const keys = await kv.keys('post:*');
      if (keys.length === 0) return [];
      
      const posts = await Promise.all(keys.map(key => kv.get(key)));
      // Filter null values and sort by scheduled_at ascending
      return posts.filter(Boolean).sort((a, b) => new Date(a.scheduled_at) - new Date(b.scheduled_at));
    } else {
      const sqlite = await getSQLiteDB();
      const rows = await sqlite.all('SELECT * FROM scheduler_queue ORDER BY scheduled_at ASC');
      return rows;
    }
  },

  // Get a single post by ID
  async getPost(id) {
    if (useKV()) {
      return await kv.get(`post:${id}`);
    } else {
      const sqlite = await getSQLiteDB();
      return await sqlite.get('SELECT * FROM scheduler_queue WHERE id = ?', id);
    }
  },

  // Add a new post
  async addPost(post) {
    const newPost = {
      id: post.id || Math.random().toString(36).substring(2, 15),
      image_url: post.image_url,
      caption: post.caption || '',
      hashtags: post.hashtags || '',
      keywords: post.keywords || '',
      created_at: post.created_at || new Date().toISOString(),
      scheduled_at: post.scheduled_at,
      posted_at: null,
      status: post.status || 'queued',
      error_message: null
    };

    if (useKV()) {
      await kv.set(`post:${newPost.id}`, newPost);
    } else {
      const sqlite = await getSQLiteDB();
      await sqlite.run(
        `INSERT INTO scheduler_queue (id, image_url, caption, hashtags, keywords, created_at, scheduled_at, posted_at, status, error_message)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          newPost.id,
          newPost.image_url,
          newPost.caption,
          newPost.hashtags,
          newPost.keywords,
          newPost.created_at,
          newPost.scheduled_at,
          newPost.posted_at,
          newPost.status,
          newPost.error_message
        ]
      );
    }
    return newPost;
  },

  // Update an existing post
  async updatePost(id, updates) {
    const post = await this.getPost(id);
    if (!post) throw new Error(`Post with ID ${id} not found`);

    const updatedPost = { ...post, ...updates };

    if (useKV()) {
      await kv.set(`post:${id}`, updatedPost);
    } else {
      const sqlite = await getSQLiteDB();
      const fields = [];
      const values = [];
      
      for (const [key, val] of Object.entries(updates)) {
        fields.push(`${key} = ?`);
        values.push(val);
      }
      
      values.push(id);
      await sqlite.run(
        `UPDATE scheduler_queue SET ${fields.join(', ')} WHERE id = ?`,
        values
      );
    }
    return updatedPost;
  },

  // Delete a post
  async deletePost(id) {
    if (useKV()) {
      await kv.del(`post:${id}`);
    } else {
      const sqlite = await getSQLiteDB();
      await sqlite.run('DELETE FROM scheduler_queue WHERE id = ?', id);
    }
    return true;
  },

  // Get the next post to publish (scheduled_at <= now, status = 'queued')
  async getNextPostToPublish() {
    const now = new Date().toISOString();
    if (useKV()) {
      const posts = await this.getAllPosts();
      // Find the oldest queued post scheduled in the past or now
      return posts.find(post => post.status === 'queued' && post.scheduled_at <= now);
    } else {
      const sqlite = await getSQLiteDB();
      return await sqlite.get(
        "SELECT * FROM scheduler_queue WHERE status = 'queued' AND scheduled_at <= ? ORDER BY scheduled_at ASC LIMIT 1",
        now
      );
    }
  },

  // Get configuration settings
  async getSettings() {
    if (useKV()) {
      return (await kv.get('settings')) || {};
    } else {
      const sqlite = await getSQLiteDB();
      const rows = await sqlite.all('SELECT * FROM settings');
      const settings = {};
      for (const row of rows) {
        settings[row.key] = row.value;
      }
      return settings;
    }
  },

  // Save configuration settings
  async saveSettings(settings) {
    if (useKV()) {
      await kv.set('settings', settings);
    } else {
      const sqlite = await getSQLiteDB();
      // Use transaction to insert/replace all settings
      await sqlite.exec('BEGIN TRANSACTION');
      try {
        for (const [key, val] of Object.entries(settings)) {
          await sqlite.run(
            'INSERT OR REPLACE INTO settings (key, value) VALUES (?, ?)',
            [key, String(val)]
          );
        }
        await sqlite.exec('COMMIT');
      } catch (err) {
        await sqlite.exec('ROLLBACK');
        throw err;
      }
    }
    return settings;
  }
};
