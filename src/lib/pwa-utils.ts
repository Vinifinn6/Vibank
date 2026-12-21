export type DevicePlatform = "ios" | "android" | "desktop";

export function detectDevicePlatform(): DevicePlatform {
  if (typeof window === "undefined" || typeof navigator === "undefined") {
    return "desktop";
  }

  const ua = navigator.userAgent || "";
  const isIOS =
    /iPad|iPhone|iPod/i.test(ua) ||
    (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);

  if (isIOS) return "ios";
  if (/Android/i.test(ua)) return "android";
  return "desktop";
}

export function isStandaloneDisplayMode(): boolean {
  if (typeof window === "undefined") return false;

  const mediaStandalone =
    typeof window.matchMedia === "function" &&
    window.matchMedia("(display-mode: standalone)").matches;

  const iosStandalone =
    "standalone" in window.navigator &&
    Boolean((window.navigator as Navigator & { standalone?: boolean }).standalone);

  return mediaStandalone || iosStandalone;
}

export function isPushApiSupported(): boolean {
  if (typeof window === "undefined") return false;
  return (
    "Notification" in window &&
    "serviceWorker" in navigator &&
    "PushManager" in window
  );
}

export function isNotificationApiSupported(): boolean {
  if (typeof window === "undefined") return false;
  return "Notification" in window;
}

export function urlBase64ToUint8Array(base64String: string): Uint8Array<ArrayBuffer> {
  const padding = "=".repeat((4 - (base64String.length % 4)) % 4);
  const base64 = (base64String + padding).replace(/-/g, "+").replace(/_/g, "/");
  const rawData = window.atob(base64);
  const buffer = new ArrayBuffer(rawData.length);
  const outputArray = new Uint8Array(buffer);
  for (let i = 0; i < rawData.length; i++) {
    outputArray[i] = rawData.charCodeAt(i);
  }
  return outputArray;
}

export async function showLocalDeviceNotification(params: {
  title: string;
  body: string;
  url?: string;
  tag?: string;
}): Promise<boolean> {
  if (typeof window === "undefined" || !("Notification" in window)) {
    return false;
  }
  if (Notification.permission !== "granted") {
    return false;
  }

  try {
    if ("serviceWorker" in navigator) {
      const registration = await navigator.serviceWorker.ready;
      if (registration && typeof registration.showNotification === "function") {
        await registration.showNotification(params.title, {
          body: params.body,
          icon: "/icons/icon-192.png",
          badge: "/icons/badge-72.png",
          tag: params.tag ?? "aureo-local",
          data: { url: params.url ?? "/" },
        });
        return true;
      }
    }

    const notification = new Notification(params.title, {
      body: params.body,
      icon: "/icons/icon-192.png",
      tag: params.tag ?? "aureo-local",
    });
    notification.onclick = () => {
      window.focus();
      if (params.url) {
        window.location.href = params.url;
      }
      notification.close();
    };
    return true;
  } catch {
    return false;
  }
}
