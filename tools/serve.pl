#!/usr/bin/perl
# Tiny static file server for this folder, only on this computer (127.0.0.1).
# Used by start-mac.command when Python is not installed. Perl ships with macOS.
use strict; use warnings; use IO::Socket::INET;
$SIG{PIPE} = 'IGNORE';
my ($root, $port) = (shift // '.', shift // 8765);
my %mime = (html => 'text/html; charset=utf-8', js => 'text/javascript', mjs => 'text/javascript', css => 'text/css',
  json => 'application/json', wasm => 'application/wasm', task => 'application/octet-stream', png => 'image/png',
  jpg => 'image/jpeg', jpeg => 'image/jpeg', gif => 'image/gif', svg => 'image/svg+xml', ico => 'image/x-icon',
  mp3 => 'audio/mpeg', mp4 => 'video/mp4', md => 'text/plain; charset=utf-8', txt => 'text/plain; charset=utf-8');
my $srv;
for my $p ($port .. $port + 10) {
  $srv = IO::Socket::INET->new(LocalAddr => '127.0.0.1', LocalPort => $p, Listen => 32, ReuseAddr => 0, Proto => 'tcp');
  if ($srv) { $port = $p; last }
}
die "8765-8775 端口都被占用了\n" unless $srv;
$| = 1;
print "URL http://127.0.0.1:$port/\n";
sub reply { my ($c, $code, $type, $len) = @_; print $c "HTTP/1.0 $code\r\nContent-Type: $type\r\nContent-Length: $len\r\nCache-Control: no-cache\r\nConnection: close\r\n\r\n" }
$SIG{CHLD} = 'IGNORE';
while (my $c = $srv->accept) {
  # one child per connection, so an idle browser pre-connection never blocks the page
  my $pid = fork();
  if (!defined $pid) { close $c; next }
  if ($pid) { close $c; next }
  close $srv; alarm 30;
  binmode $c;
  my $req = <$c>;
  if (!defined $req) { close $c; exit 0 }
  while (my $h = <$c>) { last if $h =~ /^\r?\n$/ }
  my ($m, $path) = $req =~ m{^(GET|HEAD) (\S+)};
  if (!$m) { reply($c, '405 Method Not Allowed', 'text/plain', 0); close $c; exit 0 }
  $path =~ s/[?#].*//s;
  $path =~ s/%([0-9A-Fa-f]{2})/chr(hex($1))/ge;
  $path .= 'index.html' if $path =~ m{/$};
  my $file = $root . $path;
  if ($path !~ m{^/} || $path =~ m{(^|/)\.\.(/|$)} || !-f $file || !open(my $fh, '<:raw', $file)) {
    reply($c, '404 Not Found', 'text/plain', 9); print $c 'Not found' if $m eq 'GET'; close $c; exit 0;
  } else {
    my ($ext) = $file =~ /\.([^.\/]+)$/;
    reply($c, '200 OK', $mime{lc($ext // '')} // 'application/octet-stream', -s $file);
    if ($m eq 'GET') { local $/ = \65536; while (defined(my $buf = <$fh>)) { print $c $buf } }
    close $fh;
  }
  close $c;
  exit 0;
}
