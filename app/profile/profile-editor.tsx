"use client";

import { ChangeEvent, useMemo, useState } from "react";

interface ProfileEditorProps {
  email: string;
  initialFirstName: string;
  initialLastName: string;
  initialPhone: string;
  initialAvatar: string;
}

const MAX_AVATAR_DATA_URL_CHARS = 300000;
const TARGET_AVATAR_DATA_URL_CHARS = 280000;
const MAX_AVATAR_SOURCE_BYTES = 8_000_000;

function loadImageFromDataUrl(dataUrl: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const image = new Image();
    image.onload = () => resolve(image);
    image.onerror = () => reject(new Error("Could not read image."));
    image.src = dataUrl;
  });
}

function canvasToDataUrl(canvas: HTMLCanvasElement, quality: number): string {
  return canvas.toDataURL("image/jpeg", quality);
}

async function compressAvatarToDataUrl(file: File): Promise<string> {
  const sourceDataUrl = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === "string") resolve(reader.result);
      else reject(new Error("Could not read image file."));
    };
    reader.onerror = () => reject(new Error("Could not read image file."));
    reader.readAsDataURL(file);
  });

  const image = await loadImageFromDataUrl(sourceDataUrl);
  const maxDimension = 512;
  const scale = Math.min(1, maxDimension / Math.max(image.width, image.height));
  const width = Math.max(1, Math.floor(image.width * scale));
  const height = Math.max(1, Math.floor(image.height * scale));

  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const context = canvas.getContext("2d");
  if (!context) throw new Error("Could not process image.");

  context.drawImage(image, 0, 0, width, height);

  let quality = 0.9;
  let dataUrl = canvasToDataUrl(canvas, quality);

  while (dataUrl.length > TARGET_AVATAR_DATA_URL_CHARS && quality > 0.4) {
    quality -= 0.1;
    dataUrl = canvasToDataUrl(canvas, quality);
  }

  if (dataUrl.length > MAX_AVATAR_DATA_URL_CHARS) {
    throw new Error("Image is still too large. Please choose a smaller image.");
  }

  return dataUrl;
}

export function ProfileEditor({
  email,
  initialFirstName,
  initialLastName,
  initialPhone,
  initialAvatar
}: ProfileEditorProps) {
  const [firstName, setFirstName] = useState(initialFirstName);
  const [lastName, setLastName] = useState(initialLastName);
  const [phone, setPhone] = useState(initialPhone);
  const [avatar, setAvatar] = useState(initialAvatar);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);

  const initials = useMemo(() => {
    const a = firstName.trim().charAt(0);
    const b = lastName.trim().charAt(0);
    return `${a}${b}`.toUpperCase() || "U";
  }, [firstName, lastName]);

  async function readAvatarFile(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    if (!file) return;
    if (!file.type.startsWith("image/")) {
      setError("Please choose an image file.");
      return;
    }
    if (file.size > MAX_AVATAR_SOURCE_BYTES) {
      setError("Image too large. Use an image under 8MB.");
      return;
    }

    try {
      const dataUrl = await compressAvatarToDataUrl(file);
      setAvatar(dataUrl);
      setError(null);
      setMessage(null);
    } catch (avatarError) {
      setError(
        avatarError instanceof Error
          ? avatarError.message
          : "Could not process image."
      );
    }
  }

  async function saveProfile() {
    setSaving(true);
    setError(null);
    setMessage(null);
    try {
      const response = await fetch("/api/profile", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          first_name: firstName,
          last_name: lastName,
          phone_number: phone,
          avatar_data_url: avatar || null
        })
      });
      const payload = await response.json();
      if (!response.ok) {
        throw new Error(payload.error ?? "Could not save profile.");
      }
      setMessage("Profile updated.");
    } catch (saveError) {
      setError(saveError instanceof Error ? saveError.message : "Could not save profile.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <section className="rounded-2xl border border-border bg-white p-4 shadow-card sm:p-5">
      <h2 className="text-base font-semibold text-ink">Profile Info</h2>
      <p className="mt-1 text-sm text-slate-600">
        Update the person using EasyNote on this account.
      </p>

      <div className="mt-4 flex items-center gap-3">
        <div className="h-16 w-16 overflow-hidden rounded-full border border-border bg-slate-100 sm:h-20 sm:w-20">
          {avatar ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={avatar} alt="Profile avatar" className="h-full w-full object-cover" />
          ) : (
            <div className="flex h-full w-full items-center justify-center text-lg font-semibold text-slate-500 sm:text-xl">
              {initials}
            </div>
          )}
        </div>
        <label className="text-xs text-slate-700 sm:text-sm">
          Profile picture
          <input
            type="file"
            accept="image/*"
            onChange={readAvatarFile}
            className="mt-1 block w-full text-xs text-slate-500 file:mr-2 file:rounded-full file:border-0 file:bg-slate-900 file:px-2.5 file:py-1.5 file:text-xs file:font-medium file:text-white sm:file:mr-3 sm:file:px-3 sm:file:py-2"
          />
        </label>
      </div>

      <p className="mt-3 text-xs text-slate-500">Account email: {email || "Not available"}</p>

      <div className="mt-3 grid gap-3 sm:grid-cols-2">
        <label className="text-sm text-slate-700">
          First name
          <input
            value={firstName}
            onChange={(e) => setFirstName(e.target.value)}
            placeholder="First name"
            className="mt-1 w-full rounded-xl border border-border px-3 py-2 text-sm outline-none ring-accent focus:ring-2"
          />
        </label>
        <label className="text-sm text-slate-700">
          Last name
          <input
            value={lastName}
            onChange={(e) => setLastName(e.target.value)}
            placeholder="Last name"
            className="mt-1 w-full rounded-xl border border-border px-3 py-2 text-sm outline-none ring-accent focus:ring-2"
          />
        </label>
      </div>

      <label className="mt-3 block text-sm text-slate-700">
        Phone number
        <input
          value={phone}
          onChange={(e) => setPhone(e.target.value)}
          placeholder="+15551234567"
          className="mt-1 w-full rounded-xl border border-border px-3 py-2 text-sm outline-none ring-accent focus:ring-2"
        />
      </label>

      <button
        onClick={saveProfile}
        disabled={saving}
        className="mt-4 rounded-xl bg-slate-900 px-4 py-2 text-sm font-medium text-white disabled:opacity-60"
      >
        {saving ? "Saving..." : "Save changes"}
      </button>

      {message ? (
        <p className="mt-3 rounded-lg bg-green-50 px-3 py-2 text-sm text-green-700">
          {message}
        </p>
      ) : null}
      {error ? (
        <p className="mt-3 rounded-lg bg-red-50 px-3 py-2 text-sm text-red-600">{error}</p>
      ) : null}
    </section>
  );
}

