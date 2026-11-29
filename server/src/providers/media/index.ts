import { GooglePhotosProvider } from './GooglePhotosProvider.js';
import { registerMediaProvider } from './MediaProvider.js';
import { UploadProvider } from './UploadProvider.js';

registerMediaProvider(new GooglePhotosProvider());
registerMediaProvider(new UploadProvider());

export { getMediaProvider } from './MediaProvider.js';
