#!/usr/bin/env bash
# One-time setup for an Oracle Cloud Always Free VM running Ubuntu.
# Run as the default ubuntu user:  bash setup-vm.sh
set -euo pipefail

# Docker Engine + compose plugin
curl -fsSL https://get.docker.com | sudo sh
sudo usermod -aG docker "$USER"

# Oracle's Ubuntu images ship iptables rules that reject 80/443.
# Insert the allow rules before the default REJECT rule and persist them.
sudo iptables -I INPUT 6 -m state --state NEW -p tcp --dport 80 -j ACCEPT
sudo iptables -I INPUT 6 -m state --state NEW -p tcp --dport 443 -j ACCEPT
sudo DEBIAN_FRONTEND=noninteractive apt-get install -y iptables-persistent
sudo netfilter-persistent save

sudo mkdir -p /opt/study-english
sudo chown "$USER":"$USER" /opt/study-english

echo "Done. Log out and back in so the docker group applies."
echo "Remember: also open ports 80 and 443 in the VCN security list (OCI console)."
