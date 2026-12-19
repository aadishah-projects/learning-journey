$ErrorActionPreference = "Stop"

$sourcePage = "https://ioe.tu.edu.np/pages/computer-engineering-curriculum-structure-2635"
$archiveRoot = Join-Path $PSScriptRoot "..\public\syllabi\computer-engineering"
New-Item -ItemType Directory -Path $archiveRoot -Force | Out-Null

$response = Invoke-WebRequest -Uri $sourcePage -UseBasicParsing
if ($response.StatusCode -ne 200) {
  throw "Could not read the official curriculum page (HTTP $($response.StatusCode))."
}

# Normalize HTML spacing entities before extracting heading and table positions.
$html = $response.Content.Replace("&nbsp;", " ").Replace("&#160;", " ")
$headings = [regex]::Matches($html, '(?is)Year\s+(I{1,3}|IV)\s*:\s*Part\s*(I{1,2})')
if ($headings.Count -ne 8) {
  throw "Expected the eight semester headings on the curriculum page; found $($headings.Count). No PDFs were downloaded."
}

function ConvertTo-SafeSlug([string] $value) {
  $slug = [System.Net.WebUtility]::HtmlDecode($value).ToLowerInvariant()
  $slug = [regex]::Replace($slug, '[^a-z0-9]+', '-')
  return $slug.Trim('-')
}

function Get-CellText([string] $cellHtml) {
  $text = [regex]::Replace($cellHtml, '(?is)<[^>]+>', ' ')
  return [System.Net.WebUtility]::HtmlDecode(($text -replace '\s+', ' ')).Trim()
}

$yearNumbers = @{ I = 1; II = 2; III = 3; IV = 4 }
$partNumbers = @{ I = 1; II = 2 }
$documents = [System.Collections.Generic.List[object]]::new()
$rows = [regex]::Matches($html, '(?is)<tr\b[^>]*>(.*?)</tr>')

foreach ($row in $rows) {
  $rowHtml = $row.Groups[1].Value
  $urls = @([regex]::Matches($rowHtml, '(?is)href="([^"]+\.pdf[^"]*)"') | ForEach-Object {
    [System.Net.WebUtility]::HtmlDecode($_.Groups[1].Value)
  })
  if ($urls.Count -eq 0) { continue }

  $heading = $null
  foreach ($candidate in $headings) {
    if ($candidate.Index -lt $row.Index) { $heading = $candidate } else { break }
  }
  if (-not $heading) { throw "A PDF row did not belong to a semester section." }

  $year = $heading.Groups[1].Value.ToUpperInvariant()
  $part = $heading.Groups[2].Value.ToUpperInvariant()
  $semesterNumber = (($yearNumbers[$year] - 1) * 2) + $partNumbers[$part]
  $cells = @([regex]::Matches($rowHtml, '(?is)<td\b[^>]*>(.*?)</td>') | ForEach-Object {
    Get-CellText $_.Groups[1].Value
  })
  if ($cells.Count -lt 3) { throw "A curriculum row is missing its course code or title." }

  $courseCode = $cells[1]
  $courseTitle = $cells[2]
  $baseName = "S{0:D2}-{1}-{2}" -f $semesterNumber, (ConvertTo-SafeSlug $courseCode), (ConvertTo-SafeSlug $courseTitle)
  for ($index = 0; $index -lt $urls.Count; $index++) {
    $role = if ($urls.Count -gt 1 -and $index -eq 1) { "micro-syllabus" } else { "course-syllabus" }
    $fileName = if ($urls.Count -gt 1) { "$baseName-$role.pdf" } else { "$baseName.pdf" }
    $relativePath = "semester-{0:D2}/$fileName" -f $semesterNumber
    $destination = Join-Path $archiveRoot $relativePath
    $destinationDirectory = Split-Path -Parent $destination
    New-Item -ItemType Directory -Path $destinationDirectory -Force | Out-Null

    if (-not (Test-Path -LiteralPath $destination -PathType Leaf)) {
      Invoke-WebRequest -Uri $urls[$index] -OutFile $destination -UseBasicParsing
    }

    $pdfBytes = [System.IO.File]::ReadAllBytes($destination)
    if ($pdfBytes.Length -lt 5 -or [System.Text.Encoding]::ASCII.GetString($pdfBytes, 0, 5) -ne "%PDF-") {
      Remove-Item -LiteralPath $destination -Force
      throw "The response for $($urls[$index]) was not a valid PDF."
    }

    $documents.Add([pscustomobject]@{
      semester = $semesterNumber
      yearPart = "Year $year, Part $part"
      courseCode = $courseCode
      courseTitle = $courseTitle
      role = $role
      file = $relativePath.Replace('\', '/')
      sourceUrl = $urls[$index]
      sizeBytes = $pdfBytes.Length
    })
  }
}

$manifest = [ordered]@{
  program = "Bachelor in Computer Engineering"
  institution = "Institute of Engineering, Tribhuvan University"
  curriculumPage = $sourcePage
  downloadedAt = (Get-Date).ToString("yyyy-MM-dd")
  semesterCount = 8
  documentCount = $documents.Count
  documents = @($documents)
}
$manifest | ConvertTo-Json -Depth 8 | Set-Content -LiteralPath (Join-Path $archiveRoot "manifest.json") -Encoding utf8

$readme = @"
# IOE Computer Engineering syllabus archive

This archive contains the course syllabus PDFs linked from the official [Bachelor in Computer Engineering curriculum page]($sourcePage).

- Retrieved: $($manifest.downloadedAt)
- Program sections: eight semesters (Year I–IV, Part I–II)
- Documents: $($documents.Count) PDFs, including the separately linked micro-syllabi
- Mapping and source URLs: `manifest.json`

Files are organized under `semester-01` through `semester-08`. The filenames include the semester, course code, and course title.
"@
$readme | Set-Content -LiteralPath (Join-Path $archiveRoot "README.md") -Encoding utf8

Write-Output "Downloaded and verified $($documents.Count) syllabus PDFs into $archiveRoot"
