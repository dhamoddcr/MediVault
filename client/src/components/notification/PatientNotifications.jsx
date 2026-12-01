import { useState, useEffect } from 'react';
import api from '../../services/api';
import { toast } from 'react-toastify';
import { FaBell, FaCheckDouble, FaCheck } from 'react-icons/fa';

function PatientNotifications() {
  const [notifications, setNotifications] = useState([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [loading, setLoading] = useState(false);

  const fetchNotifications = async () => {
    try {
      setLoading(true);
      const res = await api.get('/notifications');
      setNotifications(res.data?.data?.notifications || []);
      setUnreadCount(res.data?.data?.unreadCount || 0);
    } catch {
      // ignore on silent refresh
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchNotifications();
  }, []);

  const handleMarkRead = async (id) => {
    try {
      await api.patch(`/notifications/${id}/read`);
      fetchNotifications();
    } catch {
      toast.error('Failed to update notification.');
    }
  };

  const handleMarkAllRead = async () => {
    try {
      await api.patch('/notifications/read-all');
      toast.success('All notifications marked as read.');
      fetchNotifications();
    } catch {
      toast.error('Failed to mark all notifications as read.');
    }
  };

  return (
    <div className="card" style={{ marginTop: '28px' }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '16px', paddingBottom: '10px', borderBottom: '1px solid var(--border)', flexWrap: 'wrap', gap: '10px' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
          <FaBell style={{ color: unreadCount > 0 ? 'var(--warning)' : 'var(--primary)', fontSize: '1.2rem' }} />
          <h3>Notifications</h3>
          {unreadCount > 0 && (
            <span className="badge badge-danger">{unreadCount} Unread</span>
          )}
        </div>
        {unreadCount > 0 && (
          <button className="btn btn-sm btn-outline" onClick={handleMarkAllRead}>
            <FaCheckDouble /> Mark All Read
          </button>
        )}
      </div>

      {loading ? (
        <p style={{ color: 'var(--text-secondary)' }}>Loading notifications...</p>
      ) : notifications.length === 0 ? (
        <p style={{ color: 'var(--text-secondary)', textAlign: 'center', padding: '16px' }}>
          No notifications yet.
        </p>
      ) : (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '10px', maxHeight: '320px', overflowY: 'auto' }}>
          {notifications.map((n) => (
            <div
              key={n.id}
              style={{
                padding: '12px 14px',
                borderRadius: 'var(--radius-sm)',
                border: '1px solid var(--border)',
                background: n.isRead ? 'var(--bg)' : '#eff6ff',
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
                gap: '12px',
              }}
            >
              <div>
                <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                  <strong style={{ fontSize: '0.92rem' }}>{n.title}</strong>
                  <span className={`badge ${n.type === 'EMERGENCY_ACCESS' ? 'badge-danger' : 'badge-info'}`}>
                    {n.type.replace(/_/g, ' ')}
                  </span>
                </div>
                <p style={{ fontSize: '0.84rem', color: 'var(--text-secondary)', marginTop: '3px' }}>
                  {n.message}
                </p>
                <span style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>
                  {new Date(n.createdAt).toLocaleString()}
                </span>
              </div>

              {!n.isRead && (
                <button
                  className="btn btn-sm btn-outline"
                  onClick={() => handleMarkRead(n.id)}
                  title="Mark as read"
                >
                  <FaCheck />
                </button>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

export default PatientNotifications;
