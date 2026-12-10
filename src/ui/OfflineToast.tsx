import { offlineReadyToast } from '../logic/offlineReady';

/** Big, friendly note (for the grown-up) that the app has been saved and now works without internet. */
export function OfflineToast() {
  if (!offlineReadyToast.value) return null;
  return (
    <div data-offline-toast role="status"
      style={{
        position: 'fixed', left: '50%', bottom: '32px', transform: 'translateX(-50%)', zIndex: 7,
        padding: '20px 36px', borderRadius: '24px', background: '#2a9d8f', color: '#fff',
        fontSize: '32px', fontWeight: 'bold', boxShadow: '0 4px 16px rgba(0,0,0,0.3)', pointerEvents: 'none',
      }}>
      Ready to use offline
    </div>
  );
}