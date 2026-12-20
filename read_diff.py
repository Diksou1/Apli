with open('dashboard_diff.patch', 'r', encoding='utf-16le') as f:
    diff = f.read()

# Filter only deleted lines (-)
deleted_lines = [line for line in diff.split('\n') if line.startswith('-') and not line.startswith('---')]

with open('deleted_lines.txt', 'w', encoding='utf-8') as f:
    for line in deleted_lines:
        f.write(line + '\n')

print("Saved deleted lines to deleted_lines.txt")
