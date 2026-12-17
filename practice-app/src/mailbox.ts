export class Mailbox {
  private forwardingAddress = "";

  redirect(address: string): void {
    this.forwardingAddress = address;
  }

  describe(): string {
    return `Forwarding to ${this.forwardingAddress}`;
  }
}
