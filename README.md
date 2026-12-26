# Jarvis OS
A Linux system for one laptop, built on [Bazzite](https://bazzite.gg), with its own home screen. It runs from an encrypted USB drive and leaves the laptop's own drive alone.

- `Containerfile`, `build/`, `files/`: what turns Bazzite into Jarvis OS
- `home/`: the home screen
- `scripts/make-disk.sh`: puts it on a drive. `scripts/secret-scan.sh`: stops the build if anything private is in here
- `tests/`: starts it in a practice computer with Secure Boot on and a pretend Windows drive

Nothing personal, and no keys or passwords, belong in this project. "Jarvis" is a personal project name; not connected to Marvel, Bazzite or Anthropic.
