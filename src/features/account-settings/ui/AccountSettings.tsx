"use client";
import { useT } from "@shared/i18n/useT";


/**
 * Настройки аккаунта: имя, аватар, выход.
 *
 * ЧТО ЗДЕСЬ ЕСТЬ И ПОЧЕМУ
 *
 * Раньше имя задавалось один раз при регистрации и поменять его было
 * нельзя: в шапке показывалась почта, потому что имя не редактировалось.
 * Аватара не было вовсе.
 *
 * Теперь это единственное место, где меняется «как меня видят»:
 *
 *  - имя — попадает в шапку и в документы;
 *  - аватар — круглая картинка в шапке;
 *  - выход — переехал сюда из шапки, где он занимал место постоянно,
 *    хотя нужен раз в месяц.
 *
 * ПОЧЕМУ АВАТАР СЖИМАЕТСЯ В БРАУЗЕРЕ
 *
 * Файл с телефона — 3–5 МБ. Отправлять его на сервер значит гонять мегабайты
 * по мобильной сети ради картинки 32×32 в шапке. `canvas` уменьшает её до
 * 128×128 и кодирует в JPEG: 6–15 КБ вместо мегабайтов, и сервер получает
 * готовую строку, не занимаясь обработкой изображений.
 *
 * Обрезка квадратная и по центру — ровно то, что нужно круглой рамке:
 * иначе портрет «с головой у края» превратился бы в полосу.
 */
import { useEffect, useRef, useState } from "react";
import { useRouter } from "@shared/i18n/navigation";
import { Camera, Loader2, LogOut } from "lucide-react";
import { Avatar } from "@shared/ui/Avatar";
import { signOut, updateProfile } from "@features/auth/api/client";

export interface AccountSettingsProps {
  initialName: string;
  initialImage: string | null;
  email: string;
}

/** Размер стороны аватара в пикселях: с запасом под retina-экраны. */
const AVATAR_SIZE = 128;

/**
 * Квадратная обрезка по центру + сжатие в JPEG.
 *
 * `createImageBitmap` понимает HEIC и EXIF-поворот в современных
 * браузерах; если он недоступен (старый Safari), падаем на обычный
 * `<img>` — картинка может повернуться боком, но загрузится.
 */
async function toAvatarDataUrl(file: File): Promise<string> {
  let source: CanvasImageSource;
  let width = 0;
  let height = 0;

  try {
    const bitmap = await createImageBitmap(file, { imageOrientation: "from-image" });
    source = bitmap;
    width = bitmap.width;
    height = bitmap.height;
  } catch {
    const url = URL.createObjectURL(file);
    try {
      const img = await new Promise<HTMLImageElement>((resolve, reject) => {
        const el = new Image();
        el.onload = () => resolve(el);
        el.onerror = () => reject(new Error("Не удалось открыть изображение. Выберите другой файл."));
        el.src = url;
      });
      source = img;
      width = img.naturalWidth;
      height = img.naturalHeight;
    } finally {
      // Освобождаем ссылку: иначе файл висит в памяти до перезагрузки
      URL.revokeObjectURL(url);
    }
  }

  const canvas = document.createElement("canvas");
  canvas.width = AVATAR_SIZE;
  canvas.height = AVATAR_SIZE;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("Не удалось обработать изображение. Попробуйте другой браузер.");

  const side = Math.min(width, height);
  const sx = (width - side) / 2;
  const sy = (height - side) / 2;
  ctx.drawImage(source, sx, sy, side, side, 0, 0, AVATAR_SIZE, AVATAR_SIZE);

  return canvas.toDataURL("image/jpeg", 0.85);
}

export function AccountSettings({ initialName, initialImage, email }: AccountSettingsProps) {
  const $t = useT();

  const router = useRouter();
  const fileRef = useRef<HTMLInputElement>(null);

  const [name, setName] = useState(initialName);
  const [image, setImage] = useState<string | null>(initialImage);
  const [busy, setBusy] = useState(false);
  const [processing, setProcessing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);

  /**
   * «Сохранено» гаснет само.
   *
   * Иначе зелёная плашка висит, пока человек не уйдёт со страницы, и
   * через минуту уже непонятно, к какому действию она относилась.
   */
  useEffect(() => {
    if (!saved) return;
    const t = setTimeout(() => setSaved(false), 3000);
    return () => clearTimeout(t);
  }, [saved]);

  async function pickAvatar(event: React.ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    if (!file) return;
    setError(null);
    setSaved(false);
    setProcessing(true);
    try {
      if (!file.type.startsWith("image/")) {
        setError("Выберите изображение в формате PNG, JPEG или WebP.");
        return;
      }
      setImage(await toAvatarDataUrl(file));
    } catch (e) {
      setError(e instanceof Error ? e.message : "Не удалось обработать изображение. Выберите другой файл.");
    } finally {
      setProcessing(false);
      // Сбрасываем input: иначе повторный выбор того же файла не сработает
      if (fileRef.current) fileRef.current.value = "";
    }
  }

  async function save() {
    if (busy) return;
    const trimmed = name.trim();
    if (trimmed.length < 2) {
      setError("Укажите имя длиной от 2 символов.");
      return;
    }
    setError(null);
    setBusy(true);
    try {
      const changed: { name?: string; image?: string | null } = {};
      if (trimmed !== initialName) changed.name = trimmed;
      if (image !== initialImage) changed.image = image;

      if (Object.keys(changed).length === 0) {
        setSaved(true);
        return;
      }

      const result = await updateProfile(changed);
      if (!result.ok) {
        setError(result.error);
        return;
      }
      setName(trimmed);
      setSaved(true);
      /**
       * `refresh()` — чтобы шапка перечитала имя и аватар с сервера.
       * Cookie сессии обновлена библиотекой, но серверные компоненты
       * держат уже отрендеренный результат.
       */
      router.refresh();
    } finally {
      setBusy(false);
    }
  }

  async function leave() {
    setBusy(true);
    try {
      await signOut();
      // Полная перезагрузка: состояние сметы и чата в памяти не должно
      // пережить смену пользователя
      window.location.assign("/");
    } finally {
      setBusy(false);
    }
  }

  const changed = name.trim() !== initialName || image !== initialImage;
  return <section aria-labelledby="profile-heading" className="overflow-hidden rounded-2xl border border-slate-200 bg-white">
    <form onSubmit={(event) => { event.preventDefault(); void save(); }}>
      <div className="border-b border-slate-100 px-5 py-5 sm:px-7">
        <h2 id="profile-heading" className="text-base font-semibold text-slate-900">{$t("Личные данные")}</h2>
      </div>
      <div className="space-y-6 p-5 sm:p-7">
        <div className="flex items-center gap-5">
          <Avatar image={image} name={name || email} size={72} />
          <div className="min-w-0">
            <p className="mb-2.5 text-sm font-medium text-slate-900">{$t("Фото профиля")}</p>
            <input ref={fileRef} type="file" accept="image/png,image/jpeg,image/webp" onChange={pickAvatar} disabled={busy || processing} className="sr-only" tabIndex={-1} aria-hidden="true" />
            <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
              <button type="button" onClick={() => fileRef.current?.click()} disabled={busy || processing} className="inline-flex items-center gap-1.5 text-xs font-medium text-accent-700 hover:text-accent-800 disabled:opacity-50">
                {processing ? <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden /> : <Camera className="h-3.5 w-3.5" aria-hidden />}
                {$t(processing ? "Обработка…" : "Загрузить фото")}
              </button>
              {image && <button type="button" disabled={busy || processing} onClick={() => { setImage(null); setSaved(false); }} className="text-xs font-medium text-slate-500 hover:text-rose-700 disabled:opacity-50">{$t("Удалить фото")}</button>}
            </div>
            <p className="mt-2 text-xs text-slate-400">PNG, JPG, WebP</p>
          </div>
        </div>
        <div className="grid gap-5 sm:grid-cols-2">
          <div>
            <label htmlFor="account-name" className="mb-2 block text-xs font-medium text-slate-600">{$t("Имя")}</label>
            <input id="account-name" type="text" value={name} onChange={(event) => { setName(event.target.value); setSaved(false); }} autoComplete="name" disabled={busy} className="field w-full !py-2.5 !text-sm" placeholder={$t("Как к вам обращаться")} />
          </div>
          <div>
            <label htmlFor="account-email" className="mb-2 block text-xs font-medium text-slate-600">{$t("Почта")}</label>
            <input id="account-email" type="email" value={email} readOnly autoComplete="email" className="field w-full !bg-slate-50 !py-2.5 !text-sm !text-slate-500" />
          </div>
        </div>
        {error && <p role="alert" className="rounded-xl bg-rose-50 px-4 py-3 text-sm text-rose-700">{$t(error)}</p>}
      </div>
      <div className="flex flex-wrap items-center justify-between gap-4 border-t border-slate-100 bg-slate-50/50 px-5 py-4 sm:px-7">
        <button type="button" onClick={() => void leave()} disabled={busy || processing} className="inline-flex items-center gap-2 text-xs font-medium text-slate-500 transition-colors hover:text-rose-700 disabled:opacity-50"><LogOut className="h-3.5 w-3.5" aria-hidden />{$t("Выйти из аккаунта")}</button>
        <div className="ml-auto flex items-center gap-3">
          {saved && <span role="status" className="text-xs font-medium text-emerald-700">{$t("Сохранено")}</span>}
          <button type="submit" disabled={busy || processing || !changed} className="btn-primary !px-4 !py-2.5 !text-sm disabled:opacity-50">{busy && <Loader2 className="h-4 w-4 animate-spin" aria-hidden /> }{$t("Сохранить изменения")}</button>
        </div>
      </div>
    </form>
  </section>;
}
