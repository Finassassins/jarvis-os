// Starts a small Linux on the Mac and gives it exactly one whole drive. Uses only what macOS already has (Virtualization).
// hand-over --drive /dev/rdiskN --bytes SIZE --serial NAME --kernel FILE --say "KERNEL WORDS" [--start FILE] [--system FILE] [--internet] [--memory MB]
// With --usb-serial NAME as well, the drive must be a USB one with that serial number. hand-over --who diskN only says a USB drive's serial number.
// Started with sudo, it opens the drive as the administrator and then goes back to being the ordinary person before anything else runs.
import Foundation
import IOKit
import Virtualization

func stop(_ why: String) -> Never { FileHandle.standardError.write("STOPPED: \(why)\n".data(using: .utf8)!); exit(1) }
/// Asks the Mac itself which USB device this drive is part of.
func usbSerial(_ disk: String) -> String? {
    let s = IOServiceGetMatchingService(kIOMainPortDefault, IOBSDNameMatching(kIOMainPortDefault, 0, disk)); if s == 0 { return nil }; defer { IOObjectRelease(s) }
    for k in ["USB Serial Number", "kUSBSerialNumberString"] {
        if let v = IORegistryEntrySearchCFProperty(s, kIOServicePlane, k as CFString, nil, IOOptionBits(kIORegistryIterateRecursively | kIORegistryIterateParents)) as? String { return v.trimmingCharacters(in: .whitespaces) } }
    return nil
}
var given: [String: String] = [:], words = Array(CommandLine.arguments.dropFirst())
while !words.isEmpty { let k = words.removeFirst(); if k == "--internet" { given[k] = "yes" } else if words.isEmpty { stop("\(k) needs something after it") } else { given[k] = words.removeFirst() } }
if let d = given["--who"] { guard let s = usbSerial(d) else { stop("\(d) is not a USB drive") }; print(s); exit(0) }
func need(_ k: String) -> String { guard let v = given[k] else { stop("\(k) is missing") }; return v }

let path = need("--drive"); guard path.range(of: "^/dev/rdisk[0-9]+$", options: .regularExpression) != nil else { stop("\(path) is not a whole drive") }
if let s = given["--usb-serial"] { guard usbSerial(String(path.dropFirst(6))) == s else { stop("\(path) is not the USB drive with that serial number") } }
guard let bytes = UInt64(need("--bytes")) else { stop("--bytes has to be a number") }
// EXLOCK: nobody else may have it open. macOS itself refuses this while any part of the drive is still mounted.
var fd = open(path, O_RDWR | O_EXLOCK | O_NONBLOCK)
for _ in 0..<15 where fd < 0 && errno == EBUSY {   // macOS sometimes takes it back for a moment. Ask it to let go again; never force it
    let u = Process(); u.executableURL = URL(fileURLWithPath: "/usr/sbin/diskutil"); u.arguments = ["quiet", "unmountDisk", "/dev/" + path.dropFirst(6)]; try? u.run(); u.waitUntilExit(); sleep(1)
    fd = open(path, O_RDWR | O_EXLOCK | O_NONBLOCK)
}
if fd < 0 { stop("the drive could not be opened: \(String(cString: strerror(errno)))") }
_ = fcntl(fd, F_SETFL, 0)
var size: UInt32 = 0, count: UInt64 = 0   // DKIOCGETBLOCKSIZE and DKIOCGETBLOCKCOUNT
guard ioctl(fd, 0x40046418, &size) == 0, ioctl(fd, 0x40086419, &count) == 0 else { stop("the drive's size could not be read") }
guard UInt64(size) * count == bytes else { stop("the drive is \(UInt64(size) * count) bytes, not \(bytes)") }
if geteuid() == 0, let u = ProcessInfo.processInfo.environment["SUDO_UID"].flatMap({ UInt32($0) }), let g = ProcessInfo.processInfo.environment["SUDO_GID"].flatMap({ UInt32($0) }), u != 0 {
    guard setgroups(0, nil) == 0, setgid(g) == 0, setuid(u) == 0, setuid(0) != 0 else { stop("could not go back to being an ordinary person") }
}

let c = VZVirtualMachineConfiguration(); let boot = VZLinuxBootLoader(kernelURL: URL(fileURLWithPath: need("--kernel")))
if let s = given["--start"] { boot.initialRamdiskURL = URL(fileURLWithPath: s) }; boot.commandLine = need("--say"); c.bootLoader = boot
c.cpuCount = max(VZVirtualMachineConfiguration.minimumAllowedCPUCount, min(ProcessInfo.processInfo.processorCount, VZVirtualMachineConfiguration.maximumAllowedCPUCount))
c.memorySize = (UInt64(given["--memory"] ?? "") ?? 1024) << 20
let line = VZVirtioConsoleDeviceSerialPortConfiguration(); line.attachment = VZFileHandleSerialPortAttachment(fileHandleForReading: .standardInput, fileHandleForWriting: .standardOutput); c.serialPorts = [line]
c.entropyDevices = [VZVirtioEntropyDeviceConfiguration()]
let drive = VZVirtioBlockDeviceConfiguration(attachment: try VZDiskBlockDeviceStorageDeviceAttachment(fileHandle: FileHandle(fileDescriptor: fd, closeOnDealloc: false), readOnly: false, synchronizationMode: .full))
let serial = need("--serial"); do { try VZVirtioBlockDeviceConfiguration.validateBlockDeviceIdentifier(serial) } catch { stop("that serial can't be used: \(error.localizedDescription)") }
drive.blockDeviceIdentifier = serial; c.storageDevices = [drive]
if let s = given["--system"] { let d = VZVirtioBlockDeviceConfiguration(attachment: try VZDiskImageStorageDeviceAttachment(url: URL(fileURLWithPath: s), readOnly: false)); d.blockDeviceIdentifier = "helper"; c.storageDevices.append(d) }
if given["--internet"] != nil { let n = VZVirtioNetworkDeviceConfiguration(); n.attachment = VZNATNetworkDeviceAttachment(); c.networkDevices = [n] }
do { try c.validate() } catch { stop("macOS won't start this: \(error.localizedDescription)") }

var before = termios(); let typing = tcgetattr(STDIN_FILENO, &before) == 0
func tidy() { if typing { tcflush(STDIN_FILENO, TCIFLUSH); tcsetattr(STDIN_FILENO, TCSANOW, &before) }; fsync(fd); close(fd) }
class Watch: NSObject, VZVirtualMachineDelegate {
    func guestDidStop(_ m: VZVirtualMachine) { tidy(); exit(0) }
    func virtualMachine(_ m: VZVirtualMachine, didStopWithError e: Error) { tidy(); stop("the small Linux stopped: \(e.localizedDescription)") }
}
let watch = Watch(), machine = VZVirtualMachine(configuration: c); machine.delegate = watch
if typing { var raw = before; raw.c_iflag &= ~tcflag_t(ICRNL); raw.c_lflag &= ~tcflag_t(ICANON | ECHO); tcsetattr(STDIN_FILENO, TCSANOW, &raw) }
machine.start { if case .failure(let e) = $0 { tidy(); stop("the small Linux didn't start: \(e.localizedDescription)") } }
RunLoop.main.run()
