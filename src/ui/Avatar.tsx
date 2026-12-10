import { useEffect, useState } from 'preact/hooks';

/** Round photo, or a friendly emoji when there is no photo. */
export function Avatar({ photo, size }: { photo: Blob | null; size: number }) {
  const [url, setUrl] = useState<string | null>(null);

  useEffect(() => {
    if (!photo) { setUrl(null); return; }
    const u = URL.createObjectURL(photo);
    setUrl(u);
    return () => URL.revokeObjectURL(u);
  }, [photo]);

  const box = { width: `${size}px`, height: `${size}px`, borderRadius: '50%' };
  if (url) return <img src={url} alt="" style={{ ...box, objectFit: 'cover' }} />;
  return (
    <div
      aria-hidden="true"
      style={{
        ...box, display: 'flex', alignItems: 'center', justifyContent: 'center',
        background: '#ffe8a3', fontSize: `${size * 0.6}px`, margin: '0 auto',
      }}
    >
      {'\u{1F9D2}'}
    </div>
  );
}