import type { DeviceId } from './peri-config'

/* Real device photographs for the intro brief. The files live in
 * public/photos and are intentionally boring to replace: drop your own
 * 960×600 (and optional 480×300) webp/avif with the same name and update
 * the credit below. See public/photos/README.md. */

export interface DevicePhoto {
  alt: string
  title: string
  author: string
  license: string
  licenseUrl: string
  sourceUrl: string
}

const base = new URL(import.meta.env.BASE_URL, document.baseURI)

export const photoUrl = (device: DeviceId, width: 480 | 960, ext: 'avif' | 'webp') =>
  new URL(`photos/${device}${width === 480 ? '-480' : ''}.${ext}`, base).href

export const PHOTOS: Record<DeviceId, DevicePhoto> = {
  mouse: {
    alt: 'Справжня комп’ютерна миша зі сріблястим верхом на білому тлі',
    title: 'Комп’ютерна миша',
    author: 'Trostle',
    license: 'CC BY 2.0',
    licenseUrl: 'https://creativecommons.org/licenses/by/2.0/',
    sourceUrl: 'https://www.flickr.com/photos/42183150@N00/6848810640'
  },
  keyboard: {
    alt: 'Клавіші справжньої ноутбукової клавіатури Dell зблизька',
    title: 'Клавіатура Dell',
    author: 'bigpresh',
    license: 'CC BY 2.0',
    licenseUrl: 'https://creativecommons.org/licenses/by/2.0/',
    sourceUrl: 'https://www.flickr.com/photos/62806367@N00/3860586024'
  },
  webcam: {
    alt: 'Об’єктив справжньої веб-камери зі сріблястим корпусом',
    title: 'Веб-камера',
    author: 'MShades',
    license: 'CC BY 2.0',
    licenseUrl: 'https://creativecommons.org/licenses/by/2.0/',
    sourceUrl: 'https://www.flickr.com/photos/23054755@N00/2404442122'
  },
  mic: {
    alt: 'Сітка динамічного мікрофона у теплому світлі',
    title: 'Мікрофон',
    author: 'sparetomato',
    license: 'CC BY 2.0',
    licenseUrl: 'https://creativecommons.org/licenses/by/2.0/',
    sourceUrl: 'https://www.flickr.com/photos/9266894@N02/2641110677'
  },
  hdd: {
    alt: 'Відкритий жорсткий диск: пластина, коромисло з головками й шпиндель',
    title: 'Відкритий HDD',
    author: 'wwarby',
    license: 'CC BY 2.0',
    licenseUrl: 'https://creativecommons.org/licenses/by/2.0/',
    sourceUrl: 'https://www.flickr.com/photos/26782864@N00/11644168395'
  },
  ssd: {
    alt: 'Твердотілий накопичувач Samsung 830 у чорному корпусі',
    title: 'SSD Samsung 830',
    author: 'Tolbxela',
    license: 'CC BY 2.0',
    licenseUrl: 'https://creativecommons.org/licenses/by/2.0/',
    sourceUrl: 'https://www.flickr.com/photos/25147647@N04/8545762503'
  }
}
