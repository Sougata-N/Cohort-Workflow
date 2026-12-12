#!/usr/bin/env bash
# T3a: rebuild public/data/insights.json (order matters: 7 reads 1,2,4,5; 11 reads 5; 15 reads 1)
set -e; cd "$(dirname "$0")"; rm -f ../public/data/insights.json
for i in 01 02 03 04 05 06 07 08 09 10 11 12 13 15; do python3 t3_i$i.py > /dev/null; done
