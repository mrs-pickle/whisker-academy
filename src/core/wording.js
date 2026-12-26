import { FLAVOUR } from './flavour.js';

export const DEVICE_WORDS = Object.freeze([
  [/in this browser on this computer/g, 'on this device'],
  [/in this browser window/g, 'on this device'],
  [/in this browser/g, 'on this device'],
  [/This browser/g, 'This device'],
  [/Allow this page to use the microphone \(the icon in the address bar\)/g, "Allow the app to use the microphone in the device's Settings"],
  [/Reload the page/g, 'Close the app and open it again'],
  [/reload the page/g, 'close the app and open it again'],
  [/close the tab/g, 'close the app'],
  [/before you close it\./g, 'before you close the app.'],
  [/from this laptop only/g, 'from this device only'],
  [/another computer/g, 'another device'],
  [/on the computer it/g, 'on the device it'],
  [/on this computer/g, 'on this device'],
  [/Update the game/g, 'Update the app'],
  [/, or the volume keys or speaker icon on a computer/g, ''],
].map(([pattern, words]) => Object.freeze([pattern, words])));

const same = (text) => text;

export function deviceWords(flavour = FLAVOUR) {
  if (flavour !== 'app') return same;
  return (text) => DEVICE_WORDS.reduce((out, [pattern, words]) => out.replace(pattern, words), text);
}
