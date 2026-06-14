'use client';

import React, { useState, useEffect, useRef } from 'react';
import { 
  Upload, Settings, Clock, CheckCircle2, AlertTriangle, 
  Trash2, Send, Edit3, X, Loader2, Sparkles, Database, 
  Calendar, Eye, RefreshCw
} from 'lucide-react';

export default function Dashboard() {
  // Queue and history state
  const [posts, setPosts] = useState([]);
  const [settings, setSettings] = useState({
    instagram_business_account_id: '',
    facebook_page_access_token: '',
    api_version: 'v20.0',
    groq_api_key: '',
    cron_secret: ''
  });
  
  // Loading states
  const [loadingPosts, setLoadingPosts] = useState(true);
  const [actionLoadingId, setActionLoadingId] = useState(null);
  
  // Settings modal state
  const [showSettingsModal, setShowSettingsModal] = useState(false);
  const [savingSettings, setSavingSettings] = useState(false);
  
  // Image upload & analysis workflow state
  const [uploadProgress, setUploadProgress] = useState(null); // 'uploading' | 'analyzing' | null
  const [analysisError, setAnalysisError] = useState(null);
  const [currentEditPost, setCurrentEditPost] = useState(null); // The post currently being reviewed for queue
  
  // Drag over state for upload card
  const [dragActive, setDragActive] = useState(false);
  
  // Edit existing post modal state
  const [editingPost, setEditingPost] = useState(null);
  
  // Background song autocomplete states
  const [reviewSongResults, setReviewSongResults] = useState([]);
  const [showReviewSongDropdown, setShowReviewSongDropdown] = useState(false);
  const [editSongResults, setEditSongResults] = useState([]);
  const [showEditSongDropdown, setShowEditSongDropdown] = useState(false);
  
  const fileInputRef = useRef(null);

  // 1. Fetch Posts and Settings on Mount
  useEffect(() => {
    fetchPosts();
    fetchSettings();
  }, []);

  const fetchPosts = async () => {
    try {
      setLoadingPosts(true);
      const res = await fetch('/api/queue');
      const data = await res.json();
      if (data.posts) {
        setPosts(data.posts);
      }
    } catch (err) {
      console.error('Error fetching posts:', err);
    } finally {
      setLoadingPosts(false);
    }
  };
  
  const fetchSettings = async () => {
    try {
      const res = await fetch('/api/settings');
      const data = await res.json();
      if (data.settings) {
        setSettings(prev => ({ ...prev, ...data.settings }));
      }
    } catch (err) {
      console.error('Error fetching settings:', err);
    }
  };
  
  // Handle click outside to close autocomplete dropdowns
  useEffect(() => {
    const handleClickOutside = () => {
      setShowReviewSongDropdown(false);
      setShowEditSongDropdown(false);
    };
    window.addEventListener('click', handleClickOutside);
    return () => window.removeEventListener('click', handleClickOutside);
  }, []);

  const searchSongs = async (term, isEdit = false) => {
    if (!term || term.trim().length < 2) {
      if (isEdit) {
        setEditSongResults([]);
        setShowEditSongDropdown(false);
      } else {
        setReviewSongResults([]);
        setShowReviewSongDropdown(false);
      }
      return;
    }

    try {
      const res = await fetch(`/api/songs?term=${encodeURIComponent(term)}`);
      if (res.ok) {
        const data = await res.json();
        if (isEdit) {
          setEditSongResults(data.results || []);
          setShowEditSongDropdown(true);
        } else {
          setReviewSongResults(data.results || []);
          setShowReviewSongDropdown(true);
        }
      }
    } catch (err) {
      console.error('Error searching songs:', err);
    }
  };

  // 2. Schedule Auto-Calculation Logic
  const getNextAvailableSlot = (existingPosts) => {
    const slots = [9, 12, 21]; // 9 AM, 12 PM, 9 PM
    const now = new Date();
    
    // Parse all queued/scheduled dates into a format for comparison
    const scheduledDates = new Set(
      existingPosts
        .filter(p => p.status === 'queued')
        .map(p => {
          const d = new Date(p.scheduled_at);
          // Return YYYY-MM-DD HH:MM
          return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')} ${d.getHours()}:00`;
        })
    );

    // Loop through days (starting from today up to 30 days ahead)
    for (let dayOffset = 0; dayOffset < 30; dayOffset++) {
      const checkDate = new Date();
      checkDate.setDate(now.getDate() + dayOffset);
      
      const year = checkDate.getFullYear();
      const month = String(checkDate.getMonth() + 1).padStart(2, '0');
      const dateVal = String(checkDate.getDate()).padStart(2, '0');

      for (const slotHour of slots) {
        const slotDate = new Date(year, checkDate.getMonth(), checkDate.getDate(), slotHour, 0, 0);
        
        // Skip slots that are in the past for today
        if (dayOffset === 0 && slotDate <= now) {
          continue;
        }

        const slotKey = `${year}-${month}-${dateVal} ${slotHour}:00`;
        
        if (!scheduledDates.has(slotKey)) {
          // Found an available slot! Format for datetime-local input (YYYY-MM-DDTHH:mm)
          const offsetMinutes = slotDate.getTimezoneOffset();
          const localSlotDate = new Date(slotDate.getTime() - offsetMinutes * 60 * 1000);
          return localSlotDate.toISOString().slice(0, 16);
        }
      }
    }

    // Default fallback to now
    return new Date().toISOString().slice(0, 16);
  };

  // 3. File Upload and Vision Analysis Workflow
  const handleFiles = async (files) => {
    if (files.length === 0) return;
    const file = files[0];

    try {
      setUploadProgress('uploading');
      setAnalysisError(null);
      setCurrentEditPost(null);

      // A. Upload the file to server
      const formData = new FormData();
      formData.append('file', file);
      
      const uploadRes = await fetch('/api/upload', {
        method: 'POST',
        body: formData
      });

      if (!uploadRes.ok) {
        const errData = await uploadRes.json().catch(() => ({}));
        throw new Error(errData.error || 'Failed to upload image file.');
      }

      const uploadData = await uploadRes.json();
      const imageUrl = uploadData.url;

      // B. Analyze the image with Groq Vision
      setUploadProgress('analyzing');
      const analyzeRes = await fetch('/api/analyze', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          imageUrl,
          groqApiKey: settings.groq_api_key
        })
      });

      if (!analyzeRes.ok) {
        const errData = await analyzeRes.json();
        throw new Error(errData.error || 'Groq Vision analysis failed.');
      }

      const analysisData = await analyzeRes.json();

      // C. Calculate the next scheduled date slot
      const nextSlot = getNextAvailableSlot(posts);

      // D. Set current post in editing state
      setCurrentEditPost({
        image_url: imageUrl,
        caption: analysisData.caption,
        song: analysisData.song || '',
        hashtags: analysisData.hashtags,
        keywords: analysisData.keywords,
        scheduled_at: nextSlot
      });
      
      setUploadProgress(null);
    } catch (err) {
      console.error(err);
      setAnalysisError(err.message);
      setUploadProgress(null);
    }
  };

  const handleDrag = (e) => {
    e.preventDefault();
    e.stopPropagation();
    if (e.type === "dragenter" || e.type === "dragover") {
      setDragActive(true);
    } else if (e.type === "dragleave") {
      setDragActive(false);
    }
  };

  const handleDrop = (e) => {
    e.preventDefault();
    e.stopPropagation();
    setDragActive(false);
    if (e.dataTransfer.files && e.dataTransfer.files[0]) {
      handleFiles(e.dataTransfer.files);
    }
  };

  // 4. Save New/Edited Post to Queue
  const handleSaveToQueue = async () => {
    if (!currentEditPost) return;

    try {
      setActionLoadingId('saving-new');
      const res = await fetch('/api/queue', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          imageUrl: currentEditPost.image_url,
          caption: currentEditPost.caption,
          hashtags: currentEditPost.hashtags,
          keywords: currentEditPost.keywords,
          song: currentEditPost.song,
          scheduledAt: new Date(currentEditPost.scheduled_at).toISOString()
        })
      });

      if (!res.ok) {
        throw new Error('Failed to save post to queue.');
      }

      // Refresh posts list and clear editing post
      await fetchPosts();
      setCurrentEditPost(null);
    } catch (err) {
      alert(err.message);
    } finally {
      setActionLoadingId(null);
    }
  };

  // 5. Update Existing Post
  const handleUpdatePost = async () => {
    if (!editingPost) return;

    try {
      setActionLoadingId(editingPost.id);
      const res = await fetch('/api/queue', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          id: editingPost.id,
          caption: editingPost.caption,
          hashtags: editingPost.hashtags,
          keywords: editingPost.keywords,
          song: editingPost.song,
          scheduled_at: new Date(editingPost.scheduled_at).toISOString()
        })
      });

      if (!res.ok) {
        throw new Error('Failed to update post.');
      }

      await fetchPosts();
      setEditingPost(null);
    } catch (err) {
      alert(err.message);
    } finally {
      setActionLoadingId(null);
    }
  };

  // 6. Delete Post
  const handleDeletePost = async (id) => {
    if (!confirm('Are you sure you want to cancel and delete this scheduled post?')) return;

    try {
      setActionLoadingId(id);
      const res = await fetch(`/api/queue?id=${id}`, {
        method: 'DELETE'
      });

      if (!res.ok) {
        throw new Error('Failed to delete post.');
      }

      await fetchPosts();
    } catch (err) {
      alert(err.message);
    } finally {
      setActionLoadingId(null);
    }
  };

  // 7. Publish Post Instantly (Publish Now)
  const handlePublishNow = async (id) => {
    if (!confirm('This will upload and share this post directly to your Instagram feed right now. Proceed?')) return;

    try {
      setActionLoadingId(id);
      // Optimistically update status to processing locally
      setPosts(prev => prev.map(p => p.id === id ? { ...p, status: 'processing' } : p));
      
      const res = await fetch(`/api/cron/publish?id=${id}`, {
        method: 'POST'
      });

      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'Failed to publish post to Instagram.');
      }

      alert('SUCCESS! Post successfully published to Instagram!');
      await fetchPosts();
    } catch (err) {
      alert(err.message);
      await fetchPosts();
    } finally {
      setActionLoadingId(null);
    }
  };

  // 8. Save Settings
  const handleSaveSettings = async (e) => {
    e.preventDefault();
    setSavingSettings(true);
    try {
      const res = await fetch('/api/settings', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(settings)
      });

      if (!res.ok) {
        throw new Error('Failed to save settings.');
      }

      setShowSettingsModal(false);
      alert('Settings saved successfully!');
    } catch (err) {
      alert(err.message);
    } finally {
      setSavingSettings(false);
    }
  };

  // Helper formatting functions
  const formatDate = (isoStr) => {
    const d = new Date(isoStr);
    return d.toLocaleString([], { dateStyle: 'medium', timeStyle: 'short' });
  };

  const queuedPosts = posts.filter(p => p.status !== 'posted');
  const postedHistory = posts.filter(p => p.status === 'posted').reverse(); // Sort history newest first

  return (
    <div className="dashboard-container">
      {/* Header */}
      <header className="app-header">
        <div className="logo-section">
          <h1>Your Love Story</h1>
          <p>Instagram Queue & Publishing Coordinator</p>
        </div>
        <div className="header-actions">
          <button className="btn btn-secondary" onClick={() => setShowSettingsModal(true)}>
            <Settings size={18} />
            Settings
          </button>
        </div>
      </header>

      {/* Main Grid */}
      <div className="dashboard-grid">
        {/* Left Column: Upload and Analysis Area */}
        <div className="column">
          <div className="glass-panel">
            <h2 className="panel-title">
              <Upload size={20} className="post-now-indicator" />
              Upload Promotional Post
            </h2>
            
            <div className="helper-box">
              <strong>Interactive Visual Novel Posting</strong><br />
              Select an image from your computer. Groq's Vision API will analyze your screenshot and write the story hook, choices, caption, and optimized hashtags automatically.
            </div>

            {/* Drag and Drop Card */}
            <div 
              className={`upload-card ${dragActive ? 'dragover' : ''}`}
              onDragEnter={handleDrag}
              onDragOver={handleDrag}
              onDragLeave={handleDrag}
              onDrop={handleDrop}
              onClick={() => fileInputRef.current.click()}
            >
              <input 
                type="file" 
                ref={fileInputRef} 
                onChange={(e) => handleFiles(e.target.files)} 
                accept="image/*" 
                style={{ display: 'none' }} 
              />
              
              {uploadProgress ? (
                <div className="upload-loader">
                  <Loader2 size={36} className="animate-spin" style={{ margin: '0 auto 1rem', color: 'var(--accent-pink)' }} />
                  {uploadProgress === 'uploading' ? (
                    <p>Uploading image asset...</p>
                  ) : (
                    <p>Groq Vision model is writing captions...</p>
                  )}
                </div>
              ) : (
                <>
                  <div className="upload-card-icon">📸</div>
                  <p><strong>Drag & Drop</strong> your screenshot here, or <strong>click to browse</strong></p>
                  <span>Supports JPEG, PNG, WebP (Converted to RGB JPEG automatically)</span>
                </>
              )}
            </div>

            {analysisError && (
              <div className="helper-box" style={{ borderColor: 'var(--error-color)', background: 'rgba(255, 61, 0, 0.05)', marginTop: '1rem', color: '#ff8a80' }}>
                <div style={{ display: 'flex', gap: '0.5rem', alignItems: 'center' }}>
                  <AlertTriangle size={16} />
                  <strong>Analysis Failed</strong>
                </div>
                <p style={{ marginTop: '0.25rem', fontSize: '0.8rem' }}>{analysisError}</p>
              </div>
            )}

            {/* Review and Queue Form (Triggered after analysis completes) */}
            {currentEditPost && (
              <div style={{ marginTop: '2rem', borderTop: '1px solid rgba(255, 75, 125, 0.1)', paddingTop: '1.5rem' }}>
                <h3 className="panel-title" style={{ fontSize: '1.1rem', color: 'var(--accent-pink)' }}>
                  <Sparkles size={16} />
                  Review Generated Content
                </h3>

                <div style={{ display: 'flex', gap: '1.5rem', marginBottom: '1.5rem' }}>
                  <div style={{ width: '120px', height: '120px', borderRadius: '10px', overflow: 'hidden', border: '1px solid rgba(255, 255, 255, 0.1)', flexShrink: 0 }}>
                    <img src={currentEditPost.image_url} alt="To Queue" style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
                  </div>
                  <div style={{ flexGrow: 1 }}>
                    <span style={{ fontSize: '0.75rem', color: 'var(--text-muted)', textTransform: 'uppercase', fontWeight: 600 }}>File URL</span>
                    <p style={{ fontSize: '0.85rem', color: 'var(--text-secondary)', wordBreak: 'break-all', marginTop: '0.25rem' }}>{currentEditPost.image_url}</p>
                  </div>
                </div>

                <div className="form-group">
                  <label>Generated Caption</label>
                  <textarea 
                    className="form-control" 
                    value={currentEditPost.caption}
                    onChange={(e) => setCurrentEditPost({ ...currentEditPost, caption: e.target.value })}
                  />
                </div>

                <div className="form-group autocomplete-container" onClick={(e) => e.stopPropagation()}>
                  <label>Background Song</label>
                  <input 
                    type="text" 
                    className="form-control" 
                    value={currentEditPost.song}
                    onChange={(e) => {
                      const val = e.target.value;
                      setCurrentEditPost({ ...currentEditPost, song: val });
                      searchSongs(val, false);
                    }}
                    placeholder="e.g. Sparkle - Radwimps"
                  />
                  {showReviewSongDropdown && reviewSongResults.length > 0 && (
                    <div className="autocomplete-dropdown">
                      {reviewSongResults.map(track => (
                        <div 
                          key={track.id} 
                          className="autocomplete-item" 
                          onClick={() => {
                            setCurrentEditPost({ ...currentEditPost, song: track.name });
                            setShowReviewSongDropdown(false);
                          }}
                        >
                          {track.name}
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                <div className="form-group">
                  <label>Instagram Hashtags (Exactly 5)</label>
                  <input 
                    type="text" 
                    className="form-control" 
                    value={currentEditPost.hashtags}
                    onChange={(e) => setCurrentEditPost({ ...currentEditPost, hashtags: e.target.value })}
                  />
                </div>

                <div className="form-group">
                  <label>SEO Keywords</label>
                  <input 
                    type="text" 
                    className="form-control" 
                    value={currentEditPost.keywords}
                    onChange={(e) => setCurrentEditPost({ ...currentEditPost, keywords: e.target.value })}
                  />
                </div>

                <div className="form-group">
                  <label>Scheduled Posting Time (Auto-allocated next available slot)</label>
                  <input 
                    type="datetime-local" 
                    className="form-control" 
                    value={currentEditPost.scheduled_at}
                    onChange={(e) => setCurrentEditPost({ ...currentEditPost, scheduled_at: e.target.value })}
                  />
                  <span style={{ fontSize: '0.75rem', color: 'var(--text-muted)', display: 'block', marginTop: '0.35rem' }}>
                    Note: The schedule slots are 9:00 AM, 12:00 PM, and 9:00 PM IST.
                  </span>
                </div>

                <div style={{ display: 'flex', gap: '1rem', justifyContent: 'flex-end', marginTop: '1.5rem' }}>
                  <button className="btn btn-secondary" onClick={() => setCurrentEditPost(null)}>
                    Cancel
                  </button>
                  <button 
                    className="btn btn-primary" 
                    onClick={handleSaveToQueue}
                    disabled={actionLoadingId === 'saving-new'}
                  >
                    {actionLoadingId === 'saving-new' ? (
                      <>
                        <Loader2 size={16} className="animate-spin" />
                        Saving...
                      </>
                    ) : (
                      <>
                        <CheckCircle2 size={16} />
                        Add to Queue
                      </>
                    )}
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>

        {/* Right Column: Queue and History List */}
        <div className="column">
          {/* Active Queue Panel */}
          <div className="glass-panel" style={{ flexGrow: 1 }}>
            <h2 className="panel-title">
              <Clock size={20} style={{ color: 'var(--accent-purple)' }} />
              Scheduled Post Queue ({queuedPosts.length})
            </h2>

            {loadingPosts ? (
              <div style={{ textAlign: 'center', padding: '3rem 0' }}>
                <Loader2 size={32} className="animate-spin" style={{ margin: '0 auto 1rem', color: 'var(--accent-purple)' }} />
                <p style={{ color: 'var(--text-muted)' }}>Loading scheduled queue...</p>
              </div>
            ) : queuedPosts.length === 0 ? (
              <div className="empty-state">
                <div className="empty-state-icon">📭</div>
                <p>Your queue is empty!</p>
                <span style={{ fontSize: '0.85rem' }}>Upload screenshots on the left to start scheduling.</span>
              </div>
            ) : (
              <div className="queue-list">
                {queuedPosts.map(post => (
                  <div key={post.id} className="queue-item">
                    <div className="queue-item-image">
                      <img src={post.image_url} alt="Queue Thumbnail" />
                    </div>
                    <div className="queue-item-details">
                      <div className="queue-item-meta">
                        <span className="queue-item-time">
                          📅 {formatDate(post.scheduled_at)}
                        </span>
                        <span className={`badge badge-${post.status}`}>
                          {post.status}
                        </span>
                      </div>
                      
                      <p className="queue-item-caption">{post.caption}</p>
                      
                      {post.song && (
                        <div style={{ color: 'var(--accent-pink)', fontSize: '0.85rem', marginTop: '0.35rem', marginBottom: '0.35rem', display: 'flex', gap: '0.25rem', alignItems: 'center', fontWeight: 500 }}>
                          🎵 Audio: {post.song}
                        </div>
                      )}
                      
                      <span className="queue-item-tags">{post.hashtags}</span>

                      {post.error_message && (
                        <div style={{ color: 'var(--error-color)', fontSize: '0.75rem', marginTop: '0.5rem', display: 'flex', gap: '0.25rem', alignItems: 'center' }}>
                          <AlertTriangle size={12} />
                          Error: {post.error_message.substring(0, 100)}...
                        </div>
                      )}

                      <div className="queue-item-actions" style={{ marginTop: '0.75rem' }}>
                        <button 
                          className="btn btn-secondary" 
                          style={{ padding: '0.4rem 0.8rem', fontSize: '0.8rem' }}
                          onClick={() => setEditingPost(post)}
                          disabled={actionLoadingId !== null}
                        >
                          <Edit3 size={12} />
                          Edit
                        </button>
                        <button 
                          className="btn btn-secondary" 
                          style={{ padding: '0.4rem 0.8rem', fontSize: '0.8rem', color: 'var(--success-color)', borderColor: 'rgba(0, 230, 118, 0.2)' }}
                          onClick={() => handlePublishNow(post.id)}
                          disabled={actionLoadingId !== null}
                        >
                          {actionLoadingId === post.id && post.status === 'processing' ? (
                            <>
                              <Loader2 size={12} className="animate-spin" />
                              Posting...
                            </>
                          ) : (
                            <>
                              <Send size={12} />
                              Post Now
                            </>
                          )}
                        </button>
                        <button 
                          className="btn btn-danger" 
                          style={{ padding: '0.4rem 0.8rem', fontSize: '0.8rem' }}
                          onClick={() => handleDeletePost(post.id)}
                          disabled={actionLoadingId !== null}
                        >
                          <Trash2 size={12} />
                        </button>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Published History Panel */}
          <div className="glass-panel" style={{ maxHeight: '400px', overflowY: 'auto' }}>
            <h2 className="panel-title">
              <CheckCircle2 size={20} style={{ color: 'var(--success-color)' }} />
              Published History ({postedHistory.length})
            </h2>

            {loadingPosts ? null : postedHistory.length === 0 ? (
              <p style={{ color: 'var(--text-muted)', fontSize: '0.9rem', textAlign: 'center', padding: '1.5rem' }}>
                No published posts found in database history.
              </p>
            ) : (
              <div className="queue-list" style={{ gap: '0.75rem' }}>
                {postedHistory.map(post => (
                  <div key={post.id} className="queue-item" style={{ padding: '0.75rem', gap: '0.75rem' }}>
                    <div className="queue-item-image" style={{ width: '50px', height: '50px' }}>
                      <img src={post.image_url} alt="History Thumbnail" />
                    </div>
                    <div style={{ flexGrow: 1, display: 'flex', flexDirection: 'column', justifyContent: 'center' }}>
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                        <span style={{ fontSize: '0.75rem', color: 'var(--text-secondary)' }}>
                          Shared: {formatDate(post.posted_at)}
                        </span>
                        <span className="badge badge-posted" style={{ padding: '0.15rem 0.4rem', fontSize: '0.65rem' }}>
                          Published
                        </span>
                      </div>
                      <p style={{ fontSize: '0.8rem', color: 'var(--text-muted)', marginTop: '0.25rem', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                        {post.caption}
                      </p>
                      {post.song && (
                        <span style={{ fontSize: '0.75rem', color: 'var(--accent-pink)', marginTop: '0.15rem', display: 'block', fontWeight: 500 }}>
                          🎵 Audio: {post.song}
                        </span>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Settings Modal */}
      {showSettingsModal && (
        <div className="modal-overlay">
          <div className="glass-panel modal-content">
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1.5rem' }}>
              <h3 className="panel-title" style={{ margin: 0 }}>
                <Settings size={20} />
                Scheduler Settings
              </h3>
              <button 
                style={{ background: 'none', border: 'none', color: 'var(--text-muted)', cursor: 'pointer' }}
                onClick={() => setShowSettingsModal(false)}
              >
                <X size={20} />
              </button>
            </div>

            <form onSubmit={handleSaveSettings}>
              <div className="form-group">
                <label>Groq API Key (For Vision Analysis)</label>
                <input 
                  type="password" 
                  className="form-control" 
                  value={settings.groq_api_key}
                  onChange={(e) => setSettings({ ...settings, groq_api_key: e.target.value })}
                  placeholder="gsk_..."
                />
              </div>

              <div className="form-group">
                <label>Instagram Business Account ID</label>
                <input 
                  type="text" 
                  className="form-control" 
                  value={settings.instagram_business_account_id}
                  onChange={(e) => setSettings({ ...settings, instagram_business_account_id: e.target.value })}
                  placeholder="e.g. 17841440792041494"
                  required
                />
              </div>

              <div className="form-group">
                <label>Facebook Page Access Token</label>
                <textarea 
                  className="form-control" 
                  value={settings.facebook_page_access_token}
                  onChange={(e) => setSettings({ ...settings, facebook_page_access_token: e.target.value })}
                  placeholder="EAA9..."
                  required
                />
              </div>

              <div className="form-group">
                <label>Meta Graph API Version</label>
                <input 
                  type="text" 
                  className="form-control" 
                  value={settings.api_version}
                  onChange={(e) => setSettings({ ...settings, api_version: e.target.value })}
                />
              </div>

              <div className="form-group">
                <label>Vercel Cron Secret (Optional, matches env CRON_SECRET)</label>
                <input 
                  type="password" 
                  className="form-control" 
                  value={settings.cron_secret}
                  onChange={(e) => setSettings({ ...settings, cron_secret: e.target.value })}
                />
              </div>

              <div style={{ display: 'flex', gap: '1rem', justifyContent: 'flex-end', marginTop: '1.5rem' }}>
                <button 
                  type="button" 
                  className="btn btn-secondary" 
                  onClick={() => setShowSettingsModal(false)}
                >
                  Cancel
                </button>
                <button type="submit" className="btn btn-primary" disabled={savingSettings}>
                  {savingSettings ? (
                    <>
                      <Loader2 size={16} className="animate-spin" />
                      Saving...
                    </>
                  ) : (
                    'Save Settings'
                  )}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Edit Queue Item Modal */}
      {editingPost && (
        <div className="modal-overlay">
          <div className="glass-panel modal-content">
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1.5rem' }}>
              <h3 className="panel-title" style={{ margin: 0, color: 'var(--accent-purple)' }}>
                <Edit3 size={18} />
                Edit Scheduled Post
              </h3>
              <button 
                style={{ background: 'none', border: 'none', color: 'var(--text-muted)', cursor: 'pointer' }}
                onClick={() => setEditingPost(null)}
              >
                <X size={20} />
              </button>
            </div>

            <div style={{ display: 'flex', gap: '1rem', marginBottom: '1.5rem' }}>
              <div style={{ width: '80px', height: '80px', borderRadius: '8px', overflow: 'hidden', border: '1px solid rgba(255,255,255,0.1)', flexShrink: 0 }}>
                <img src={editingPost.image_url} alt="Editing Thumbnail" style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
              </div>
              <div>
                <span style={{ fontSize: '0.75rem', color: 'var(--text-muted)', textTransform: 'uppercase', fontWeight: 600 }}>Created At</span>
                <p style={{ fontSize: '0.85rem', color: 'var(--text-secondary)', marginTop: '0.15rem' }}>{formatDate(editingPost.created_at)}</p>
              </div>
            </div>

            <div className="form-group">
              <label>Caption</label>
              <textarea 
                className="form-control" 
                value={editingPost.caption}
                onChange={(e) => setEditingPost({ ...editingPost, caption: e.target.value })}
              />
            </div>

            <div className="form-group autocomplete-container" onClick={(e) => e.stopPropagation()}>
              <label>Background Song</label>
              <input 
                type="text" 
                className="form-control" 
                value={editingPost.song || ''}
                onChange={(e) => {
                  const val = e.target.value;
                  setEditingPost({ ...editingPost, song: val });
                  searchSongs(val, true);
                }}
                placeholder="e.g. Sparkle - Radwimps"
              />
              {showEditSongDropdown && editSongResults.length > 0 && (
                <div className="autocomplete-dropdown">
                  {editSongResults.map(track => (
                    <div 
                      key={track.id} 
                      className="autocomplete-item" 
                      onClick={() => {
                        setEditingPost({ ...editingPost, song: track.name });
                        setShowEditSongDropdown(false);
                      }}
                    >
                      {track.name}
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div className="form-group">
              <label>Hashtags</label>
              <input 
                type="text" 
                className="form-control" 
                value={editingPost.hashtags}
                onChange={(e) => setEditingPost({ ...editingPost, hashtags: e.target.value })}
              />
            </div>

            <div className="form-group">
              <label>Keywords</label>
              <input 
                type="text" 
                className="form-control" 
                value={editingPost.keywords}
                onChange={(e) => setEditingPost({ ...editingPost, keywords: e.target.value })}
              />
            </div>

            <div className="form-group">
              <label>Scheduled Posting Time</label>
              <input 
                type="datetime-local" 
                className="form-control" 
                value={editingPost.scheduled_at ? new Date(new Date(editingPost.scheduled_at).getTime() - new Date().getTimezoneOffset() * 60 * 1000).toISOString().slice(0, 16) : ''}
                onChange={(e) => setEditingPost({ ...editingPost, scheduled_at: e.target.value })}
              />
            </div>

            <div style={{ display: 'flex', gap: '1rem', justifyContent: 'flex-end', marginTop: '1.5rem' }}>
              <button 
                type="button" 
                className="btn btn-secondary" 
                onClick={() => setEditingPost(null)}
              >
                Cancel
              </button>
              <button 
                type="button" 
                className="btn btn-primary" 
                onClick={handleUpdatePost}
                disabled={actionLoadingId !== null}
              >
                {actionLoadingId === editingPost.id ? (
                  <>
                    <Loader2 size={16} className="animate-spin" />
                    Updating...
                  </>
                ) : (
                  'Save Changes'
                )}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
