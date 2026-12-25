/** Offers a file that was made in the browser as a download. */
export function saveFile(content: Blob, name: string): void {
  const url = URL.createObjectURL(content);
  const link = document.createElement('a');
  link.href = url;
  link.download = name;
  link.click();
  // The browser needs the address a little longer than the click lasts.
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
}
