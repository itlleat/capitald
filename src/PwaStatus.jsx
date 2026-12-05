import React, { useEffect, useState } from 'react';

export default function PwaStatus() {
  const [offline, setOffline] = useState(!navigator.onLine);
  const [installPrompt, setInstallPrompt] = useState(null);
  const [installed, setInstalled] = useState(() => window.matchMedia('(display-mode: standalone)').matches || navigator.standalone === true);
  const [update, setUpdate] = useState(null);
  const [error, setError] = useState('');

  useEffect(() => {
    function onOnline() { setOffline(false); }
    function onOffline() { setOffline(true); }
    function onInstallPrompt(event) {
      event.preventDefault();
      setInstallPrompt(event);
    }
    function onInstalled() {
      setInstalled(true);
      setInstallPrompt(null);
    }
    window.addEventListener('online', onOnline);
    window.addEventListener('offline', onOffline);
    window.addEventListener('beforeinstallprompt', onInstallPrompt);
    window.addEventListener('appinstalled', onInstalled);
    return () => {
      window.removeEventListener('online', onOnline);
      window.removeEventListener('offline', onOffline);
      window.removeEventListener('beforeinstallprompt', onInstallPrompt);
      window.removeEventListener('appinstalled', onInstalled);
    };
  }, []);

  useEffect(() => {
    if (!import.meta.env.PROD || !('serviceWorker' in navigator)) return;
    let active = true;
    let registration;
    let installing;
    function onStateChange() {
      if (active && installing?.state === 'installed' && navigator.serviceWorker.controller) setUpdate(registration);
    }
    function onUpdateFound() {
      installing = registration.installing;
      installing?.addEventListener('statechange', onStateChange);
    }
    navigator.serviceWorker.register('/sw.js', { updateViaCache: 'none' }).then(result => {
      if (!active) return;
      registration = result;
      if (registration.waiting && navigator.serviceWorker.controller) setUpdate(registration);
      registration.addEventListener('updatefound', onUpdateFound);
      if (registration.installing) onUpdateFound();
    }).catch(error => {
      console.error('Unable to register offline access:', error);
      if (active) setError('Offline access could not be enabled. Please try reloading while online.');
    });
    return () => {
      active = false;
      registration?.removeEventListener('updatefound', onUpdateFound);
      installing?.removeEventListener('statechange', onStateChange);
    };
  }, []);

  async function install() {
    try {
      await installPrompt.prompt();
      await installPrompt.userChoice;
      setInstallPrompt(null);
    } catch (error) {
      console.error('Unable to open the install prompt:', error);
      setError('The install prompt could not be opened. Use your browser menu to install the app.');
    }
  }

  function applyUpdate() {
    if (!update?.waiting) {
      setError('The update is no longer available. Reload the page to check again.');
      setUpdate(null);
      return;
    }
    navigator.serviceWorker.addEventListener('controllerchange', () => window.location.reload(), { once: true });
    update.waiting.postMessage({ type: 'SKIP_WAITING' });
  }

  return (
    <div className="pwa-area">
      {offline && <div className="pwa-notice" role="status">You appear to be offline. The calculator and previously loaded app can work offline, but accounts, saved progress, and external resources need a connection. Changes aren’t saved offline.</div>}
      {update && <div className="pwa-notice" role="status">An update is ready. Save any unfinished work before refreshing. <button className="plain-button" type="button" onClick={applyUpdate}>Update now</button></div>}
      {error && <div className="pwa-notice pwa-error" role="alert">{error}</div>}
      {!installed && <details className="pwa-install"><summary>Use Clearpath like an app</summary><div><p>Install Clearpath for quick access on your phone or computer. On iPhone or iPad, use Safari’s Share menu and choose “Add to Home Screen.” On Android or desktop, use your browser’s install or add-to-home-screen menu.</p>{installPrompt && <button className="button button-dark" type="button" onClick={install}>Install Clearpath</button>}</div></details>}
    </div>
  );
}
