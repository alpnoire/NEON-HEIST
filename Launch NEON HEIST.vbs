Set shell = CreateObject("WScript.Shell")
Set fso = CreateObject("Scripting.FileSystemObject")
projectDir = fso.GetParentFolderName(WScript.ScriptFullName)
nodeExe = "C:\Program Files\nodejs\node.exe"
launcher = projectDir & "\launcher.cjs"
command = """" & nodeExe & """ """ & launcher & """"
shell.Run command, 0, False
