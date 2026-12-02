# Фото пристроїв у брифі

Ці фотографії показуються на вступному екрані «Лабораторії 03 · пам’ять».
Вони не беруть участі в 3D-сцені й завантажуються лише тоді, коли бриф
справді на екрані (`loading="lazy"`).

## Як замінити на власні фото

1. Підготуйте кадр у пропорції **16:10** (наприклад, 960×600 px), звичайний
   предметний знімок без сторонніх об’єктів.
2. Покладіть у цю теку чотири файли з тими самими іменами, що вже є:

   | Пристрій | Великий кадр | Менший кадр |
   | --- | --- | --- |
   | RAM | `ram.avif` / `ram.webp` | `ram-480.avif` / `ram-480.webp` |
   | ROM / BIOS | `rom.avif` / `rom.webp` | `rom-480.avif` / `rom-480.webp` |
   | Кеш | `cache.avif` / `cache.webp` | `cache-480.avif` / `cache-480.webp` |
   | HDD | `hdd.avif` / `hdd.webp` | `hdd-480.avif` / `hdd-480.webp` |
   | SSD | `ssd.avif` / `ssd.webp` | `ssd-480.avif` / `ssd-480.webp` |
   | USB-флешка | `usb.avif` / `usb.webp` | `usb-480.avif` / `usb-480.webp` |
   | microSD | `microsd.avif` / `microsd.webp` | `microsd-480.avif` / `microsd-480.webp` |
   | Миша | `mouse.avif` / `mouse.webp` | `mouse-480.avif` / `mouse-480.webp` |
   | Клавіатура | `keyboard.avif` / `keyboard.webp` | `keyboard-480.avif` / `keyboard-480.webp` |
   | Веб-камера | `webcam.avif` / `webcam.webp` | `webcam-480.avif` / `webcam-480.webp` |
   | Мікрофон | `mic.avif` / `mic.webp` | `mic-480.avif` / `mic-480.webp` |

   Достатньо замінити `*.webp` — AVIF-версії браузер отримає першими, тож
   замініть і їх, якщо хочете однакового вигляду в усіх браузерах.
3. Оновіть підпис і ліцензію у `src/peri-photos.ts` (поля `alt`, `title`,
   `author`, `license`, `licenseUrl`, `sourceUrl`). Якщо фото ваше власне,
   вкажіть `license: 'Власне фото'` і приберіть посилання на джерело.

Розмір кадру не критичний: картка використовує `object-fit: cover`, тому
невелике відхилення від 16:10 обріжеться по центру.

## Поточні джерела

| Файл | Автор | Ліцензія | Джерело |
| --- | --- | --- | --- |
| `ram.*` | ElooKoN | CC BY-SA 4.0 | https://commons.wikimedia.org/wiki/File:RAM_Module_(SDRAM-DDR4).jpg |
| `rom.*` | Siarhei Besarab | CC BY-SA 4.0 | https://commons.wikimedia.org/wiki/File:BIOS_chip_MXIC_25L6406E_on_a_ThinkPad_X220_motherboard_(FRU_04W3286).jpg |
| `cache.*` | ІТ-лабораторія (схема) | CC0 1.0 | https://creativecommons.org/publicdomain/zero/1.0/ |
| `hdd.*` | wwarby | CC BY 2.0 | https://www.flickr.com/photos/26782864@N00/11644168395 |
| `ssd.*` | Tolbxela | CC BY 2.0 | https://www.flickr.com/photos/25147647@N04/8545762503 |
| `usb.*` | Killarnee | CC BY-SA 4.0 | https://commons.wikimedia.org/wiki/File:Dynet_USB_flash_drive_-_device_interior_-_01.jpg |
| `microsd.*` | Afrank99 | CC BY-SA 3.0 | https://commons.wikimedia.org/wiki/File:MicroSD_card_2GB_focus-stacked.jpg |
| `mouse.*` | Trostle | CC BY 2.0 | https://www.flickr.com/photos/42183150@N00/6848810640 |
| `keyboard.*` | bigpresh | CC BY 2.0 | https://www.flickr.com/photos/62806367@N00/3860586024 |
| `webcam.*` | MShades | CC BY 2.0 | https://www.flickr.com/photos/23054755@N00/2404442122 |
| `mic.*` | sparetomato | CC BY 2.0 | https://www.flickr.com/photos/9266894@N02/2641110677 |

Усі кадри обрізано до 16:10 і перекодовано у WebP та AVIF. Для кожної
фотографії в інтерфейсі видно підпис автора й ліцензію з посиланням на
оригінал. Схема кешу — власна робота проєкту (CC0), решта — фото з
Wikimedia Commons і Flickr.
