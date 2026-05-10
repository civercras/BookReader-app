[README.md](https://github.com/user-attachments/files/27571013/README.md)
# ORP Reader (Optimal Recognition Point)

A minimalist, open-source EPUB reader built with React Native and Expo, designed to train speed reading through visual fixation.

## How it works
The ORP (Optimal Recognition Point) system highlights the center letter of each word. By anchoring your gaze on that red point, your brain is able to decode the entire word instantly without the need for saccadic eye movements (moving your eyes from left to right). This eliminates mechanical eye friction and allows you to reach reading speeds far beyond traditional methods.

## Core Features
* **Progressive Speed:** A mathematical acceleration curve (Ease-Out) that starts at your 'Start' speed and gently eases into your 'Target' speed, helping your eyes warm up without getting dizzy.
* **Gesture Controls:** 
  * Swipe your finger left or right across the screen to rewind or fast-forward words like a dial.
  * Double-tap the sides to jump 10 words.
  * Hold to pause and check adjacent words.
* **Context Mode:** If you lose your focus, tap the eye icon to read the current paragraph in a traditional format. Tap any word to resume fluid reading from that exact spot.
* **100% Local Processing:** EPUBs are processed entirely on your device. No third-party servers, no data collection, no account required.
