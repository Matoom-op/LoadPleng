export type Status = 'Waiting' | 'Fetching metadata' | 'Downloading' | 'Processing audio' | 'Completed' | 'Failed' | 'Cancelled';
export type AudioFormat = 'Best available' | 'Original' | 'MP3' | 'FLAC' | 'WAV';
export interface DownloadTask { id: string; url: string; title: string; status: Status; progress: number; speed?: string; eta?: string; error?: string; duration?: string; filePath?: string; downloadDirectory?: string; }
