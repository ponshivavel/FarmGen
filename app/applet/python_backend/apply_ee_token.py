#!/usr/bin/env python3
"""Helper to apply an Earth Engine authorization code."""
import sys
import subprocess
import os

def main():
    if len(sys.argv) < 2:
        print("Usage: python3 python_backend/apply_ee_token.py <AUTH_CODE>")
        sys.exit(1)
    
    auth_code = sys.argv[1].strip()
    verifier_file = "/tmp/ee_verifier.txt"
    if not os.path.exists(verifier_file):
        print("Verifier file /tmp/ee_verifier.txt not found. Run flow first.")
        sys.exit(1)
        
    with open(verifier_file, "r") as f:
        verifier = f.read().strip()
        
    cmd = [
        "earthengine", "authenticate",
        f"--code-verifier={verifier}",
        f"--authorization-code={auth_code}"
    ]
    res = subprocess.run(cmd, capture_output=True, text=True)
    print(res.stdout)
    if res.stderr:
        print(res.stderr)
    sys.exit(res.returncode)

if __name__ == "__main__":
    main()
