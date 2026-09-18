import { Paths, File, Directory } from 'expo-file-system';

export interface VerifiedFileResult {
  exists: boolean;
  sizeBytes: number;
}

export class FileStorageService {
  private static audioDirName = 'just_speak_recordings';

  static async getAudioDirectory(): Promise<Directory> {
    const docDir = Paths.document;
    const audioDir = new Directory(docDir, this.audioDirName);
    if (!audioDir.exists) {
      audioDir.create();
    }
    return audioDir;
  }

  static async verifyRecordedFile(fileUri: string): Promise<VerifiedFileResult> {
    try {
      const file = new File(fileUri);
      if (!file.exists) {
        return { exists: false, sizeBytes: 0 };
      }
      const sizeBytes = file.size || 0;
      return { exists: sizeBytes > 0, sizeBytes };
    } catch {
      return { exists: false, sizeBytes: 0 };
    }
  }

  static async deleteFileSafe(fileUri: string): Promise<void> {
    try {
      const file = new File(fileUri);
      if (file.exists) {
        file.delete();
      }
    } catch {
      // Ignore cleanup error in compensating transaction
    }
  }

  static async checkFileExists(fileUri: string): Promise<boolean> {
    try {
      const file = new File(fileUri);
      return file.exists;
    } catch {
      return false;
    }
  }
}