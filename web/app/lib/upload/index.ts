export type UploadWallet = {
  address: string;
  signMessage?: (message: Uint8Array) => Promise<Uint8Array>;
};

export async function uploadImage(
  file: File,
  wallet: UploadWallet
): Promise<string> {
  void file;
  void wallet;
  throw new Error(
    "Image upload (/api/upload) is not enabled yet. You can paste an image URL or publish without an image."
  );
}
