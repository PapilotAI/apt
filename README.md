# Papilot APT Repository

Official signed APT repository metadata for [Papilot](https://papilot.ai) on Debian and Ubuntu (`amd64`).

Signing key fingerprint: `880137ACF48D4E8CA78CE9857A85E7B6DD990D51`

## Install

```sh
curl -fsSL https://papilot.ai/apt/gpg.key -o /tmp/papilot-signing.key
gpg --show-keys --with-fingerprint /tmp/papilot-signing.key
sudo install -d -m 755 /etc/apt/keyrings
sudo gpg --dearmor --output /etc/apt/keyrings/papilot.gpg /tmp/papilot-signing.key
sudo chmod 644 /etc/apt/keyrings/papilot.gpg
echo "deb [arch=amd64 signed-by=/etc/apt/keyrings/papilot.gpg,880137ACF48D4E8CA78CE9857A85E7B6DD990D51] https://papilot.ai/apt stable main" |
  sudo tee /etc/apt/sources.list.d/papilot.list
sudo apt update
sudo apt install papilot
```
