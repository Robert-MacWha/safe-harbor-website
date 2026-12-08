export function protocolIcon(url: string | undefined) {
    return url === 'https://app.bondifinance.io/assets/favicon.png'
        ? 'https://app.bondifinance.io/assets/brand/favicon-32.png'
        : url;
}
